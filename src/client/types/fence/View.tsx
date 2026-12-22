import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { FenceData } from "../../../core/types/fence-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { boardPoint, type Point, useBoardPointer } from "../../board/pointer";
import { BOARD_MAX, boardSize } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  blank,
  boardOf,
  CROSS,
  createHints,
  cycled,
  dotAt,
  EMPTY,
  follow,
  isSolved,
  LINE,
  lookOf,
  loopPoints,
  type Marks,
  reviewMarks,
  type Stroke,
  sideAt,
  sideToward,
  startStroke,
  submissionOf,
} from "./logic.ts";
import { Clue, Cross, Dots, Line } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "fence.board":
      "Loop board. Arrow keys move between cells; W, A, S, D mark the cell's top, left, bottom and right side: line, cross, empty. Backspace undoes.",
    "fence.cell": "Row {row}, column {col}",
    "fence.clue": "number {n}",
    "fence.lines": "lines: {sides}",
    "fence.crosses": "crosses: {sides}",
    "fence.side0": "top",
    "fence.side1": "right",
    "fence.side2": "bottom",
    "fence.side3": "left",
    "fence.count": "{n} of {total} numbers right",
  },
  vi: {
    "fence.board":
      "Bàn Vòng kín. Phím mũi tên để di chuyển giữa các ô; W, A, S, D đánh dấu cạnh trên, trái, dưới, phải của ô: nét, dấu nhân, trống. Backspace để hoàn tác.",
    "fence.cell": "Hàng {row}, cột {col}",
    "fence.clue": "số {n}",
    "fence.lines": "nét: {sides}",
    "fence.crosses": "dấu nhân: {sides}",
    "fence.side0": "trên",
    "fence.side1": "phải",
    "fence.side2": "dưới",
    "fence.side3": "trái",
    "fence.count": "{n} trên {total} số đã đúng",
  },
});

/** Room around the board, in cells: its border can be pressed from outside. */
const PAD = 0.4;
/** A press that moves less than this (in cells) is a tap. */
const TAP = 0.25;
/** The side each key marks: an index into core `around`. */
const SIDE_KEYS: Record<string, number> = { w: 0, d: 1, s: 2, a: 3 };

type Press = { at: Point; stroke: Stroke; moved: boolean };

export default function FenceView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as FenceData;
  const board = useMemo(() => boardOf(data), [data]);
  const { w, h } = board;
  const t = useT();
  const review = mode === "review";
  const [marks, setMarks] = useState<Marks>(() =>
    review ? reviewMarks(board, props.submission) : blank(board),
  );
  const marksRef = useRef(marks);
  /** The boards before each play, for undo. */
  const [past, setPast] = useState<readonly Marks[]>([]);
  const pastRef = useRef(past);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [hover, setHover] = useState(-1);
  // The sides a hint set, lit until the next mark; `n` fades them in anew.
  const [hinted, setHinted] = useState<{
    sides: readonly number[];
    n: number;
  } | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const tail = useRef<SVGLineElement>(null);
  const press = useRef<Press | null>(null);

  const show = (next: Marks) => {
    marksRef.current = next;
    setMarks(next);
    setHinted(null);
  };
  const remember = (next: readonly Marks[]) => {
    pastRef.current = next;
    setPast(next);
  };
  const drop = () => {
    press.current = null;
    tail.current?.removeAttribute("data-on");
  };

  /** Shows the marks, and hands them in once they are the loop. */
  const submit = (next: Marks): boolean => {
    show(next);
    if (!isSolved(board, next)) return false;
    if (!onSubmit(submissionOf(board, next)).ok) return false;
    solvedRef.current = true;
    setSolved(true);
    return true;
  };
  /** Ends a play that began at `from`: one step for Undo. */
  const settle = (from: Marks) => {
    remember([...pastRef.current, from]);
    // All closed, yet not solved: say so once.
    if (
      !solvedRef.current &&
      lookOf(board, marksRef.current).closed &&
      !lookOf(board, from).closed
    )
      setShake(true);
  };
  const play = (next: Marks) => {
    if (review || solvedRef.current) return;
    const from = marksRef.current;
    submit(next);
    settle(from);
  };

  const undo = () => {
    if (review || solvedRef.current) return;
    const live = press.current?.stroke;
    drop();
    if (live && live.trail.length > 0) {
      show(live.base);
      return;
    }
    const last = pastRef.current.at(-1);
    if (!last) return;
    remember(pastRef.current.slice(0, -1));
    show(last);
  };

  // Review shows the solved board with no input.
  useEffect(() => {
    if (review && !solvedRef.current)
      show(reviewMarks(board, props.submission));
  }, [review, board, props.submission]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    show(blank(board));
    remember([]);
    setShake(false);
    solvedRef.current = false;
    setSolved(false);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  const hints = useMemo(() => createHints(data), [data]);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    const hint = hints.next(marksRef.current);
    if (!hint) return;
    play(hint.marks);
    setHinted({ sides: hint.sides, n: ++count.current });
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

  /** The tail runs from the pen toward the pointer, along the grid. */
  const drawTail = (s: Stroke, p: Point) => {
    const el = tail.current;
    if (!el) return;
    const side = sideToward(board, s.dot, p);
    if (side < 0 || s.erase || s.marks[side] === LINE) {
      el.removeAttribute("data-on");
      return;
    }
    const at = dotAt(board, s.dot);
    const flat = side < board.flat;
    el.setAttribute("x1", String(at.x));
    el.setAttribute("y1", String(at.y));
    el.setAttribute("x2", String(flat ? p.x : at.x));
    el.setAttribute("y2", String(flat ? at.y : p.y));
    el.setAttribute("data-on", "");
  };

  const track = (p: Point, kind: string) => {
    const now = press.current;
    if (!now || solvedRef.current) return;
    now.moved ||= Math.hypot(p.x - now.at.x, p.y - now.at.y) >= TAP;
    if (!now.moved) return;
    const next = follow(board, now.stroke, p);
    if (next !== now.stroke) {
      now.stroke = next;
      tick(kind);
      if (submit(next.marks)) {
        drop();
        settle(next.base);
        return;
      }
    }
    drawTail(next, p);
  };

  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    pad: PAD,
    enabled: !review,
    onDown: (c, _kind, at) => {
      // The roving focus follows, so the keys go on from the pressed cell.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${c.x}"][data-y="${c.y}"]`)
        ?.focus({ preventScroll: true });
      if (solvedRef.current) return;
      setHover(-1);
      const stroke = startStroke(board, marksRef.current, at);
      press.current = { at, stroke, moved: false };
    },
    onEnter: (_c, kind, p) => track(p, kind),
    onTrack: track,
    onUp: () => {
      const now = press.current;
      drop();
      if (!now) return;
      if (now.stroke.trail.length > 0) settle(now.stroke.base);
      else if (!now.moved)
        play(cycled(marksRef.current, sideAt(board, now.at)));
    },
  });

  const look = useMemo(() => lookOf(board, marks), [board, marks]);

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const i = y * w + x;
      const n = board.clues[i] ?? -1;
      const named = (mark: number) =>
        (board.around[i] ?? [])
          .flatMap((e, k) => (marks[e] === mark ? t(`fence.side${k}`) : []))
          .join(", ");
      const lines = named(LINE);
      const crosses = named(CROSS);
      return [
        t("fence.cell", { row: String(y + 1), col: String(x + 1) }),
        ...(n < 0 ? [] : [t("fence.clue", { n: String(n) })]),
        ...(lines ? [t("fence.lines", { sides: lines })] : []),
        ...(crosses ? [t("fence.crosses", { sides: crosses })] : []),
      ].join(", ");
    },
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    const key = e.key.toLowerCase();
    if (!Object.hasOwn(SIDE_KEYS, key)) {
      keys.onKeyDown(e);
      return;
    }
    e.preventDefault();
    const { x, y } = keys.focus;
    const side = board.around[y * w + x]?.[SIDE_KEYS[key] ?? 0];
    if (side !== undefined && !e.repeat && !press.current)
      play(cycled(marksRef.current, side));
  };

  const onHover = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons !== 0) return;
    const root = rootRef.current;
    if (!root || review || solvedRef.current) return;
    const at = { x: e.clientX, y: e.clientY };
    const p = boardPoint(root.getBoundingClientRect(), at, w, h, PAD);
    setHover(p ? sideAt(board, p) : -1);
  };

  const renderCell = (x: number, y: number) => {
    const i = y * w + x;
    const n = board.clues[i] ?? -1;
    return n < 0 ? null : <Clue n={n} state={look.clues[i]} />;
  };

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  const width = Math.min(BOARD_MAX, Math.round((w + 2 * PAD) * cell));
  const over = solved || review;
  const loop = useMemo(
    () => (over ? loopPoints(board, marks) : ""),
    [over, board, marks],
  );
  const sides = (mark: number) =>
    marks.flatMap((m, e) => (m === mark ? e : []));
  const numbers = board.clues.flatMap((n, i) => (n < 0 ? [] : look.clues[i]));

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "fence anim-shake" : "fence"}
      data-state={review ? "review" : "play"}
      style={{ "--fence-board-w": `${width}px` }}
      onKeyDown={onKeyDown}
      onPointerMove={onHover}
      onPointerLeave={() => setHover(-1)}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Grid
        w={w}
        h={h}
        pad={PAD}
        class="fence-grid"
        label={t("fence.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={
          review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
        }
        over={
          <>
            {hinted && !over && (
              <g key={hinted.n} class="fence__hints">
                {hinted.sides.map((e) => (
                  <Line key={e} board={board} side={e} class="fence__hint" />
                ))}
              </g>
            )}
            {hover >= 0 && !over && marks[hover] === EMPTY && (
              <Line board={board} side={hover} class="fence__hover" />
            )}
            {!over &&
              sides(CROSS).map((e) => <Cross key={e} board={board} side={e} />)}
            <line ref={tail} class="fence-line fence__tail" />
            {sides(LINE).map((e) => (
              <Line key={e} board={board} side={e} />
            ))}
            <Dots board={board} wrong={look.branches} />
            {solved && (
              <polygon
                class="bf-path-sheen"
                points={loop}
                pathLength={100}
                stroke-dasharray="10 110"
                style={{ "--sheen-from": "10", "--sheen-to": "-100" }}
              />
            )}
          </>
        }
      >
        {loop && (
          <polygon
            class={solved ? "fence__inside is-new" : "fence__inside"}
            points={loop}
          />
        )}
      </Grid>
      <span class="sr-only" aria-live="polite">
        {t("fence.count", {
          n: String(numbers.filter((s) => s === "done").length),
          total: String(numbers.length),
        })}
      </span>
    </div>
  );
}
