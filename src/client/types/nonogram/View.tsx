import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { NonogramData } from "../../../core/types/nonogram-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { cellAt, type Point, useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  type Axis,
  act,
  applyHint,
  blank,
  type Cell,
  CROSS,
  FILL,
  layoutOf,
  linePath,
  lineStates,
  lockAxis,
  type Mark,
  type Marks,
  type Mode,
  nextHint,
  nextMark,
  numbersOf,
  paint,
  reviewMarks,
  solvedBy,
  submissionOf,
} from "./logic.ts";
import {
  ColClue,
  ColGutter,
  Cross,
  RowClue,
  RowGutter,
  Tile,
} from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "nonogram.board": "Pixel board",
    "nonogram.cell": "Row {row}, column {col}",
    "nonogram.filled": "filled",
    "nonogram.crossed": "marked empty",
    "nonogram.empty": "empty",
    "nonogram.clues": "row numbers {row}, column numbers {col}",
    "nonogram.mode": "Mode",
    "nonogram.fill": "Fill",
    "nonogram.cross": "Cross",
  },
  vi: {
    "nonogram.board": "Bàn Pixel",
    "nonogram.cell": "Hàng {row}, cột {col}",
    "nonogram.filled": "đã tô",
    "nonogram.crossed": "đánh dấu trống",
    "nonogram.empty": "trống",
    "nonogram.clues": "số của hàng {row}, số của cột {col}",
    "nonogram.mode": "Chế độ",
    "nonogram.fill": "Tô",
    "nonogram.cross": "Gạch",
  },
});

/** A touch held this long on its first cell crosses it, whatever the mode. */
const LONG_PRESS_MS = 400;
/** The solve wave's longest delay, in --stagger steps (any board size). */
const WAVE_STEPS = 8;

/** One pointer gesture: its start cell's change, repeated along one line
 * from the board as it was at the press. */
type Gesture = {
  start: Cell;
  base: Marks;
  from: Mark;
  to: Mark;
  axis: Axis | null;
  /** The line's last cell, "x,y" (a repaint only when it moves). */
  end: string;
  kind: string;
};
// A counter for keyed one-shot animations (hint ring).
type Shot = { i: number; n: number };

export default function NonogramView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as NonogramData;
  const { w, h } = data;
  const t = useT();
  const review = mode === "review";
  const [marks, setMarks] = useState<Marks>(() =>
    review ? reviewMarks(data, props.submission) : blank(data),
  );
  const marksRef = useRef<Marks>(marks);
  const history = useRef<Marks[]>([]);
  const [tool, setTool] = useState<Mode>("fill");
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [hinted, setHinted] = useState<Shot | null>(null);
  const count = useRef(0);
  const gesture = useRef<Gesture | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: Marks) => {
    marksRef.current = next;
    setMarks(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };
  const stopHold = () => {
    clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
  };
  const live = () => !review && !solvedRef.current;

  /** A board whose filled cells give every clue submits (crosses are empty). */
  const settle = () => {
    const now = marksRef.current;
    if (!solvedBy(data, now)) return;
    if (onSubmit(submissionOf(data, now)).ok) markSolved(true);
    else setShake(true);
  };

  /** One undoable step to `next`. */
  const commit = (next: Marks) => {
    history.current.push(marksRef.current);
    show(next);
    setHinted(null);
  };

  /** A key or a right-click: one cell acted on in `m`. */
  const actOn = (c: Cell, m: Mode) => {
    if (!live()) return;
    commit(act(marksRef.current, w, c, m));
    settle();
  };

  const undo = () => {
    if (review) return;
    const prev = history.current.pop();
    if (!prev) return;
    show(prev);
    setHinted(null);
  };

  // Review shows the solved picture with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) show(reviewMarks(data, props.submission));
  }, [review, data, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    stopHold();
    gesture.current = null;
    history.current = [];
    show(blank(data));
    setShake(false);
    markSolved(false);
    setHinted(null);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press fixes one wrong mark, else fills one cell of the
  // solution (one undoable step); a ring pulses on that cell.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (!live()) return;
    const hnt = nextHint(data, marksRef.current);
    if (!hnt) return;
    commit(applyHint(marksRef.current, hnt));
    setHinted({ i: hnt.i, n: ++count.current });
    settle();
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [marks, review, onCanUndo]);

  useEffect(() => stopHold, []);

  const states = useMemo(() => lineStates(data, marks), [data, marks]);
  const layout = useMemo(() => layoutOf(data), [data]);

  const focusCell = (x: number, y: number) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };

  /** The drag's line after the pointer moved to `pt` (board units). */
  const follow = (pt: Point, kind: string) => {
    const g = gesture.current;
    if (!g) return;
    // Kept on the board: drifting off an edge cell is not a drag.
    const cur = {
      x: Math.min(w - 1, Math.max(0, Math.floor(pt.x))),
      y: Math.min(h - 1, Math.max(0, Math.floor(pt.y))),
    };
    if (!g.axis) {
      g.axis = lockAxis(g.start, cur);
      if (!g.axis) return;
      stopHold();
    }
    const path = linePath(g.start, cur, g.axis, w, h);
    const last = path[path.length - 1] ?? g.start;
    const end = `${last.x},${last.y}`;
    if (end === g.end) return;
    g.end = end;
    tick(kind);
    show(paint(g.base, w, path, g.from, g.to));
  };

  // The press acts on its cell at once (one undoable step for the whole
  // gesture); a drag repeats that change along a straight line; a touch held
  // still turns it into a cross; the release submits a finished board.
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c, kind) => {
      focusCell(c.x, c.y);
      stopHold();
      gesture.current = null;
      if (!live()) return;
      const base = marksRef.current;
      const from = base[c.y * w + c.x] ?? 0;
      const g: Gesture = {
        start: c,
        base,
        from,
        to: nextMark(from, tool),
        axis: null,
        end: `${c.x},${c.y}`,
        kind,
      };
      gesture.current = g;
      commit(paint(base, w, [c], g.from, g.to));
      if (kind === "mouse" || tool === "cross") return;
      holdTimer.current = setTimeout(() => {
        holdTimer.current = undefined;
        if (gesture.current !== g || g.axis) return;
        g.to = nextMark(g.from, "cross");
        show(paint(g.base, w, [g.start], g.from, g.to));
        tick(g.kind);
      }, LONG_PRESS_MS);
    },
    onEnter: (_c, kind, pt) => follow(pt, kind),
    onTrack: (pt, kind) => follow(pt, kind),
    onUp: () => {
      stopHold();
      if (!gesture.current) return;
      gesture.current = null;
      settle();
    },
  });

  // Right-click crosses one cell (the board pointer takes the left button only).
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 2) return;
    const el = rootRef.current;
    if (!el || !live()) return;
    const c = cellAt(
      el.getBoundingClientRect(),
      { x: e.clientX, y: e.clientY },
      w,
      h,
    );
    if (!c) return;
    e.preventDefault();
    focusCell(c.x, c.y);
    actOn(c, "cross");
  };

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const m = marks[y * w + x];
      return [
        t("nonogram.cell", { row: String(y + 1), col: String(x + 1) }),
        t(
          m === FILL
            ? "nonogram.filled"
            : m === CROSS
              ? "nonogram.crossed"
              : "nonogram.empty",
        ),
        t("nonogram.clues", {
          row: numbersOf(data.rows[y] ?? []).join(" "),
          col: numbersOf(data.cols[x] ?? []).join(" "),
        }),
      ].join(", ");
    },
    // Space or Enter fills or clears; X or Shift+Space crosses (below).
    onActivate: (c) => actOn(c, "fill"),
    // Backspace takes the last step back, like the Undo button.
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    if (e.key === "x" || e.key === "X" || (e.key === " " && e.shiftKey)) {
      e.preventDefault();
      actOn(keys.focus, "cross");
      return;
    }
    keys.onKeyDown(e);
  };

  const wave = Math.min(1, WAVE_STEPS / Math.max(1, w + h - 2));

  const renderCell = (x: number, y: number) => {
    const i = y * w + x;
    const m = marks[i];
    return (
      <>
        {m === FILL && (
          <Tile
            class={solved ? "is-solved" : undefined}
            style={{ "--i": String((x + y) * wave) }}
          />
        )}
        {m === CROSS && <Cross />}
        {hinted?.i === i && (
          <rect
            key={hinted.n}
            class="pixel__hint"
            x={0.04}
            y={0.04}
            width={0.92}
            height={0.92}
            rx={0.14}
          />
        )}
      </>
    );
  };

  // Every 5th line a little heavier on a big board, to count by.
  const major: { x1: number; y1: number; x2: number; y2: number }[] = [];
  if (w >= 10 || h >= 10) {
    for (let x = 5; x < w; x += 5) major.push({ x1: x, y1: 0, x2: x, y2: h });
    for (let y = 5; y < h; y += 5) major.push({ x1: 0, y1: y, x2: w, y2: y });
  }

  const { font, left, top, maxWidth } = layout;
  const across = w + 0.1;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key and pointer events bubble from the board inside
    <div
      class={shake ? "pixel anim-shake" : "pixel"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onContextMenu={(e) => {
        if ((e.target as Element | null)?.closest?.(".pixel__board"))
          e.preventDefault();
      }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="pixel__board"
        style={{
          maxWidth: `${maxWidth}px`,
          gridTemplateColumns: `minmax(0, ${left}fr) minmax(0, ${across}fr)`,
        }}
      >
        <span class="pixel__corner" />
        <ColGutter w={w} top={top}>
          {data.cols.map((c, x) => (
            <ColClue
              key={x}
              clue={c}
              k={x}
              font={font}
              top={top}
              class={clueClass(states[h + x])}
            />
          ))}
        </ColGutter>
        <RowGutter h={h} left={left}>
          {data.rows.map((c, y) => (
            <RowClue
              key={y}
              clue={c}
              k={y}
              font={font}
              left={left}
              class={clueClass(states[y])}
            />
          ))}
        </RowGutter>
        <Board
          w={w}
          h={h}
          label={t("nonogram.board")}
          rootRef={rootRef}
          renderCell={review ? undefined : renderCell}
          cellProps={
            review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
          }
        >
          {/* The finished picture: whole cells, the grid lines under it */}
          {review &&
            marks.map((m, i) =>
              m === FILL ? (
                <rect
                  key={i}
                  class="pixel__pic"
                  x={i % w}
                  y={Math.floor(i / w)}
                  width={1}
                  height={1}
                />
              ) : null,
            )}
          {!review &&
            major.map((l) => (
              <line
                key={`${l.x1},${l.y1},${l.x2}`}
                class="pixel__major"
                {...l}
              />
            ))}
        </Board>
      </div>
      {!review && (
        <fieldset class="pixel__modes">
          <legend class="pixel__sr">{t("nonogram.mode")}</legend>
          <button
            type="button"
            class="pixel__mode"
            aria-pressed={tool === "fill"}
            onClick={() => setTool("fill")}
          >
            <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true">
              <rect
                x={2}
                y={2}
                width={12}
                height={12}
                rx={2}
                fill="currentColor"
              />
            </svg>
            {t("nonogram.fill")}
          </button>
          <button
            type="button"
            class="pixel__mode"
            aria-pressed={tool === "cross"}
            onClick={() => setTool("cross")}
          >
            <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true">
              <path
                d="M4 4l8 8M12 4l-8 8"
                fill="none"
                stroke="currentColor"
                stroke-width={2}
                stroke-linecap="round"
              />
            </svg>
            {t("nonogram.cross")}
          </button>
        </fieldset>
      )}
    </div>
  );
}

const clueClass = (s: string | undefined) =>
  s === "done" ? "is-done" : s === "wrong" ? "is-wrong" : undefined;
