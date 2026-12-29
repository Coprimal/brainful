import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type FleetData, numbersOf } from "../../../core/types/fleet-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import {
  type Axis,
  type Cell,
  linePath,
  lockAxis,
  paint,
} from "../../board/paint";
import { cellAt, type Point, useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  act,
  applyHint,
  blank,
  clashes,
  EMPTY,
  foundShips,
  type Mark,
  type Marks,
  NUMBER,
  nextHint,
  nextMark,
  numberStates,
  reviewMarks,
  rowsOf,
  SHIP,
  solvedBy,
  WATER,
  waterMark,
} from "./logic.ts";
import { Count, Hull, Sea, Ship, Wave } from "./Shapes.tsx";
import "./view.css";

// The fleet board: tap a cell to go through ship, water and nothing; drag to
// give a line of cells the same mark. Ship cells beside each other grow into
// one hull, and the ships still to find are drawn under the board.

addMessages({
  en: {
    "fleet.board": "Fleet board",
    "fleet.cell": "Row {row}, column {col}",
    "fleet.number": "number {n}",
    "fleet.ship": "ship",
    "fleet.water": "water",
    "fleet.empty": "empty",
    "fleet.clash": "wrong",
    "fleet.list": "Ships to find",
    "fleet.length": "Ship of {n}",
    "fleet.found": "found",
  },
  vi: {
    "fleet.board": "Bàn Hạm đội",
    "fleet.cell": "Hàng {row}, cột {col}",
    "fleet.number": "số {n}",
    "fleet.ship": "tàu",
    "fleet.water": "nước",
    "fleet.empty": "trống",
    "fleet.clash": "sai",
    "fleet.list": "Các tàu cần tìm",
    "fleet.length": "Tàu {n} ô",
    "fleet.found": "đã thấy",
  },
});

const NAMES = {
  [EMPTY]: "fleet.empty",
  [SHIP]: "fleet.ship",
  [WATER]: "fleet.water",
};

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
};
// A counter for keyed one-shot animations (hint ring).
type Shot = { i: number; n: number };

export default function FleetView(props: ViewProps) {
  const { level, mode, submission, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const data = level.data as FleetData;
  const h = data.rows.length;
  const w = data.rows[0]?.length ?? 0;
  const t = useT();
  const review = mode === "review";
  const [marks, setMarks] = useState<Marks>(() =>
    review ? reviewMarks(data, submission) : blank(data),
  );
  const marksRef = useRef<Marks>(marks);
  const history = useRef<Marks[]>([]);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [hinted, setHinted] = useState<Shot | null>(null);
  const count = useRef(0);
  const gesture = useRef<Gesture | null>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: Marks) => {
    marksRef.current = next;
    setMarks(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };
  const live = () => !review && !solvedRef.current;

  /** Submits as soon as the ship cells are right (water notes do not count). */
  const settle = () => {
    const now = marksRef.current;
    if (!solvedBy(data, now)) return;
    if (onSubmit({ rows: rowsOf(data, now) }).ok) markSolved(true);
    else setShake(true);
  };

  /** One undoable step to `next`; a drag under way ends with it. */
  const commit = (next: Marks) => {
    gesture.current = null;
    history.current.push(marksRef.current);
    show(next);
    setHinted(null);
  };

  /** A key or a right-click: one cell changed by `change`. */
  const actOn = (c: Cell, change: (cur: Mark) => Mark) => {
    if (!live()) return;
    const next = act(marksRef.current, w, c, change);
    if (next === marksRef.current) return;
    commit(next);
    settle();
  };

  const undo = () => {
    if (!live()) return;
    const prev = history.current.pop();
    if (!prev) return;
    gesture.current = null;
    show(prev);
    setHinted(null);
  };

  useEffect(() => {
    if (review) show(reviewMarks(data, submission));
  }, [review, data, submission]);

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    gesture.current = null;
    history.current = [];
    show(blank(data));
    setShake(false);
    markSolved(false);
    setHinted(null);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (!live()) return;
    const hint = nextHint(data, marksRef.current);
    if (!hint) return;
    commit(applyHint(marksRef.current, hint));
    setHinted({ i: hint.i, n: ++count.current });
    settle();
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [marks, review, onCanUndo]);

  const numbers = useMemo(() => numbersOf(data), [data]);
  const states = useMemo(() => numberStates(data, marks), [data, marks]);
  const bad = useMemo(() => clashes(data, marks), [data, marks]);
  const found = useMemo(() => foundShips(data, marks), [data, marks]);

  const focusCell = ({ x, y }: Cell) => {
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
    g.axis ??= lockAxis(g.start, cur);
    if (!g.axis) return;
    const path = linePath(g.start, cur, g.axis, w, h);
    const last = path[path.length - 1] ?? g.start;
    const end = `${last.x},${last.y}`;
    if (end === g.end) return;
    g.end = end;
    tick(kind);
    show(paint(g.base, w, path, g.from, g.to));
  };

  // The press changes its cell at once (one undoable step for the whole
  // gesture); a drag repeats that along a straight line, on the cells in the
  // start cell's old state; the release submits a finished board.
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c) => {
      focusCell(c);
      gesture.current = null;
      if (!live()) return;
      const base = marksRef.current;
      const from = base[c.y * w + c.x] ?? NUMBER;
      if (from === NUMBER) return;
      const to = nextMark(from);
      commit(paint(base, w, [c], from, to));
      const end = `${c.x},${c.y}`;
      gesture.current = { start: c, base, from, to, axis: null, end };
    },
    onEnter: (_c, kind, pt) => follow(pt, kind),
    onTrack: (pt, kind) => follow(pt, kind),
    onUp: () => {
      if (!gesture.current) return;
      gesture.current = null;
      settle();
    },
  });

  // Right-click marks one cell as water, or clears that (the board pointer
  // takes the left button only).
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 2) return;
    const el = rootRef.current;
    if (!el || !live()) return;
    const at = { x: e.clientX, y: e.clientY };
    const c = cellAt(el.getBoundingClientRect(), at, w, h);
    if (!c) return;
    e.preventDefault();
    focusCell(c);
    actOn(c, waterMark);
  };

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const i = y * w + x;
      const m = marks[i] ?? EMPTY;
      const parts = [
        t("fleet.cell", { row: String(y + 1), col: String(x + 1) }),
        m === NUMBER
          ? t("fleet.number", { n: String(numbers[i]) })
          : t(NAMES[m]),
      ];
      if (bad.has(i) || states[i] === "wrong") parts.push(t("fleet.clash"));
      return parts.join(", ");
    },
    // Space or Enter goes round like a tap; X marks water (below).
    onActivate: (c) => actOn(c, nextMark),
    // Backspace takes the last step back, like the Undo button.
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    if (e.key === "x" || e.key === "X") {
      e.preventDefault();
      actOn(keys.focus, waterMark);
      return;
    }
    keys.onKeyDown(e);
  };

  const isShip = (x: number, y: number) =>
    x < w && y < h && marks[y * w + x] === SHIP;

  const renderCell = (x: number, y: number) => {
    const i = y * w + x;
    const m = marks[i];
    const state = review || solved ? "done" : (states[i] ?? "open");
    return (
      <>
        {m === NUMBER && <Count n={numbers[i] ?? 0} state={state} />}
        {m === WATER && <Wave />}
        {m === SHIP && (
          <Hull
            right={isShip(x + 1, y)}
            down={isShip(x, y + 1)}
            class={[
              bad.has(i) ? "is-wrong" : "",
              solved ? "is-solved" : "",
            ].join(" ")}
          />
        )}
        {hinted?.i === i && (
          <rect
            key={hinted.n}
            class="fleet__hint"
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

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key and pointer events bubble from the board inside
    <div
      class={shake ? "fleet anim-shake" : "fleet"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onContextMenu={(e) => {
        if ((e.target as Element | null)?.closest?.(".bf-grid"))
          e.preventDefault();
      }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Grid
        w={w}
        h={h}
        label={t("fleet.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={
          review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
        }
      >
        {marks.map((m, i) =>
          m === NUMBER || m === WATER ? (
            <Sea
              key={i}
              x={i % w}
              y={Math.floor(i / w)}
              wrong={states[i] === "wrong"}
            />
          ) : null,
        )}
      </Grid>
      <div class="fleet__list" dir="auto">
        <span>{t("fleet.list")}</span>
        <ul>
          {data.ships.map((n, k) => (
            <li key={k} class={found[k] ? "is-found" : undefined}>
              <svg
                viewBox={`0.1 0.1 ${n - 0.2} 0.8`}
                style={{ width: `${(n - 0.2) * 24}px` }}
                role="img"
                aria-label={[
                  t("fleet.length", { n: String(n) }),
                  ...(found[k] ? [t("fleet.found")] : []),
                ].join(", ")}
              >
                <Ship length={n} />
              </svg>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
