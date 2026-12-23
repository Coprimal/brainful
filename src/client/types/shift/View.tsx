import type { RefObject } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { isArrow, spot, step } from "../../board/moves.ts";
import { Outline, PAD } from "../../board/Outline";
import { type Point, useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { boardSize } from "../../board/size";
import { WithGoal } from "../../board/WithGoal";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  boardOf,
  cellsOf,
  fits,
  fold,
  isRow,
  isSolved,
  nextHint,
  pushesOf,
  reviewTurns,
  type ShiftData,
  type State,
  snap,
  stateAfter,
  type Turn,
} from "./logic.ts";
import { Arrow, Line, Picture, Tiles } from "./Shapes.tsx";
import "./view.css";

// The shift board: drag a row or a column (it follows the finger, and what
// leaves on one side comes back on the other), or tap an arrow at its end. The
// turns made so far are the one source of truth; undo pops one.

addMessages({
  en: {
    "shift.board":
      "Shifting Rows board. Arrow keys move the frame; with Shift they push its row or column. Backspace takes the last push back.",
    "shift.a": "circle",
    "shift.b": "diamond",
    "shift.c": "triangle",
    "shift.row": "row {row}: {cells}",
    "shift.at": "row {row}, column {col}",
    "shift.r": "Push row {i} right",
    "shift.l": "Push row {i} left",
    "shift.d": "Push column {i} down",
    "shift.u": "Push column {i} up",
    "shift.back": "Too many pushes by now, so the hint went back to the start.",
    "shift.full": "Too many pushes by now. Undo some, or reset.",
  },
  vi: {
    "shift.board":
      "Bàn Dịch hàng. Phím mũi tên để di chuyển khung; giữ Shift để đẩy hàng hoặc cột của khung. Backspace để lùi lại một lần đẩy.",
    "shift.a": "tròn",
    "shift.b": "thoi",
    "shift.c": "tam giác",
    "shift.row": "hàng {row}: {cells}",
    "shift.at": "hàng {row}, cột {col}",
    "shift.r": "Đẩy hàng {i} sang phải",
    "shift.l": "Đẩy hàng {i} sang trái",
    "shift.d": "Đẩy cột {i} xuống",
    "shift.u": "Đẩy cột {i} lên",
    "shift.back": "Đã đẩy quá nhiều lần, nên gợi ý quay về lúc đầu.",
    "shift.full": "Đã đẩy quá nhiều lần. Hãy hoàn tác bớt hoặc làm lại.",
  },
});

/** Room for the arrows around the cells, in cell units. */
const EDGE = 0.72;
/** One cell of the goal's picture, in px. */
const GOAL_CELL = 21;
/** One push of admin's solution, played back (ms). */
const SOLUTION_MS = 800;
/** A drag has chosen its line after this much, in cells. */
const CHOOSE = 0.12;

/** A line on its way to its place: from how far off, in cells, and a count
 * that starts the animation again. */
type Flight = { line: string; from: number; n: number };

const WAYS = [
  { k: "r", by: 1, word: "shift.r" },
  { k: "r", by: -1, word: "shift.l" },
  { k: "c", by: 1, word: "shift.d" },
  { k: "c", by: -1, word: "shift.u" },
] as const;

export default function ShiftView(props: ViewProps) {
  const { mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const { data } = props.level;
  const b = useMemo(() => boardOf(data as ShiftData), [data]);
  const { n } = b;
  const cells = useMemo(() => cellsOf(n), [n]);
  const t = useT();
  const clip = useId();
  const review = mode === "review";
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    review ? reviewTurns(b, submission) : [],
  );
  const turnsRef = useRef(turns);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [hinted, setHinted] = useState<{ line: string; n: number } | null>(
    null,
  );
  const count = useRef(0);
  // The cell the keys are on.
  const [at, setAt] = useState(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // Where the finger took hold, the line it moves (none yet: null) and how far
  // that line is off its place now.
  const grip = useRef<{ x: number; y: number; from: Point } | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const heldRef = useRef<string | null>(null);
  const off = useRef(0);
  const drag = useRef<SVGGElement>(null);
  const [left, play] = useReplay(SOLUTION_MS, revealed ? turns.length : 0);

  const ended = () => review || solvedRef.current;
  const move = (line: string, d: number) =>
    isRow(line) ? `translate(${d}px, 0px)` : `translate(0px, ${d}px)`;
  const hold = (line: string | null) => {
    heldRef.current = line;
    setHeld(line);
  };
  const drop = () => {
    grip.current = null;
    off.current = 0;
    hold(null);
  };
  const fly = (line: string, from: number) =>
    setFlight({ line, from, n: ++count.current });

  const show = (next: readonly Turn[]) => {
    turnsRef.current = next;
    setTurns(next);
    setFlight(null);
    setHinted(null);
  };

  /** One turn on; the line comes from `from` cells off its new place. */
  const go = (turn: Turn, from = -turn.by): boolean => {
    const next = [...turnsRef.current, turn];
    if (!fits(next)) {
      toast(t("shift.full"));
      return false;
    }
    show(next);
    fly(turn.line, from);
    if (!isSolved(b, next)) return true;
    if (onSubmit({ moves: pushesOf(next) }).ok) {
      solvedRef.current = true;
      setSolved(true);
    } else setShake(true);
    return true;
  };

  const undo = () => {
    const last = turnsRef.current.at(-1);
    if (ended() || !last) return;
    show(turnsRef.current.slice(0, -1));
    fly(last.line, last.by);
  };

  // Review shows the end with no input; admin's solution plays the pushes,
  // over and over. After the player's own last push the board is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    drop();
    const past = reviewTurns(b, submission);
    show(past);
    if (revealed) play(past.length);
  }, [review, b, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    drop();
    play(0);
    solvedRef.current = false;
    setSolved(false);
    setShake(false);
    show([]);
    setAt(0);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    drop();
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    drop();
    const hint = nextHint(b, turnsRef.current);
    const turn = hint.turns[turnsRef.current.length];
    if (hint.kind === "back") {
      show([]);
      toast(t("shift.back"));
    } else if (turn) {
      go(turn);
      setHinted({ line: turn.line, n: count.current });
    }
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && turns.length > 0);
  }, [turns, review, solved, onCanUndo]);

  const track = (p: Point) => {
    const g = grip.current;
    if (!g) return;
    const [dx, dy] = [p.x - g.from.x, p.y - g.from.y];
    if (heldRef.current === null) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < CHOOSE) return;
      hold(Math.abs(dx) >= Math.abs(dy) ? `r${g.y}` : `c${g.x}`);
    }
    const line = heldRef.current ?? "";
    off.current = isRow(line) ? dx : dy;
    if (drag.current)
      drag.current.style.transform = move(line, off.current % n);
  };

  useBoardPointer(rootRef, {
    cols: n,
    rows: n,
    pad: EDGE,
    enabled: !review,
    onDown: ({ x, y }, kind, p) => {
      drop();
      if (ended()) return;
      setFlight(null);
      setHinted(null);
      setAt(y * n + x);
      // The board's rim still takes hold of a line; the arrows lie past it.
      const side = (v: number) => (v < -PAD ? -1 : v > n + PAD ? 1 : 0);
      const [sx, sy] = [side(p.x), side(p.y)];
      if (sx === 0 && sy === 0) grip.current = { x, y, from: p };
      else if (sx === 0 || sy === 0) {
        tick(kind);
        go(sx === 0 ? { line: `c${x}`, by: sy } : { line: `r${y}`, by: sx });
      }
    },
    onEnter: (_c, _kind, p) => track(p),
    onTrack: track,
    onUp: () => {
      const line = heldRef.current;
      const d = off.current;
      drop();
      if (!line) return;
      const k = snap(d);
      const by = fold(n, k);
      if (by === 0 || !go({ line, by }, d - k))
        fly(line, by === 0 ? d - k : d % n);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    rootRef.current?.setAttribute("data-kbd", "");
    if (e.key === "Backspace") {
      e.preventDefault();
      drop();
      undo();
      return;
    }
    if (!isArrow(e.key)) return;
    e.preventDefault();
    if (ended()) return;
    if (!e.shiftKey) {
      setAt(step(cells, at, e.key));
      return;
    }
    if (e.repeat) return;
    drop();
    const { x, y } = spot(cells, at);
    const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const across = e.key === "ArrowRight" || e.key === "ArrowLeft";
    go({ line: across ? `r${y}` : `c${x}`, by });
  };

  const shown = turns.slice(0, Math.max(0, turns.length - left));
  const s = stateAfter(b, shown);
  // Admin's solution: the push just shown moves like the player's own.
  const last = shown.at(-1);
  const going =
    review && revealed
      ? last && { line: last.line, from: -last.by, n: shown.length }
      : flight;
  const line = held ?? going?.line;

  const words = (state: State) =>
    Array.from({ length: n }, (_, y) =>
      t("shift.row", {
        row: String(y + 1),
        cells: [...state.slice(y * n, y * n + n)]
          .map((c) => t(`shift.${c as "a" | "b" | "c"}`))
          .join(", "),
      }),
    ).join("; ");
  const { cell } = boardSize(n, n, Number.POSITIVE_INFINITY);
  const frame = spot(cells, at);
  const mark = hinted && Number(hinted.line[1]);
  return (
    <WithGoal
      alt={words(b.goal)}
      width={(n + 2 * PAD) * GOAL_CELL}
      picture={<Picture n={n} s={b.goal} />}
    >
      <div
        class={shake ? "shift anim-shake" : "shift"}
        onAnimationEnd={(e) => {
          if (e.animationName === "shake") setShake(false);
        }}
      >
        <svg
          ref={rootRef}
          class="bf-grid shift-board"
          viewBox={`${-EDGE} ${-EDGE} ${n + 2 * EDGE} ${n + 2 * EDGE}`}
          style={{ maxWidth: `${Math.round((n + 2 * EDGE) * cell)}px` }}
          role="application"
          aria-label={t("shift.board")}
          tabindex={review ? undefined : 0}
          data-state={review ? "review" : "play"}
          data-held={held ? "" : undefined}
          onKeyDown={review ? undefined : onKeyDown}
          onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
        >
          <Outline b={cells} />
          <clipPath id={clip}>
            <rect width={n} height={n} />
          </clipPath>
          <g class="shift-cells" clip-path={`url(#${clip})`}>
            <Tiles n={n} s={s} but={line} />
            {line &&
              (held ? (
                <g
                  key="held"
                  ref={drag}
                  style={{ transform: move(line, off.current % n) }}
                >
                  <Line n={n} s={s} line={line} />
                </g>
              ) : (
                <g
                  key={going?.n}
                  class="shift-fly"
                  style={{ "--from": move(line, going?.from ?? 0) }}
                >
                  <Line n={n} s={s} line={line} />
                </g>
              ))}
          </g>
          <g class="shift-arrows">
            {WAYS.flatMap(({ k, by, word }) =>
              Array.from({ length: n }, (_, i) => {
                const out = by > 0 ? n + (PAD + EDGE) / 2 : -(PAD + EDGE) / 2;
                const [x, y] = k === "r" ? [out, i + 0.5] : [i + 0.5, out];
                return (
                  <g
                    key={`${k}${i}${by}`}
                    class="shift-press"
                    transform={`translate(${x} ${y})`}
                    {...(review
                      ? {}
                      : {
                          role: "button",
                          tabindex: -1,
                          "aria-label": t(word, { i: String(i + 1) }),
                          // Pointers push in onDown; this is for a click
                          // without one, as screen readers make.
                          onClick: (e: MouseEvent) => {
                            if (e.detail !== 0 || ended()) return;
                            drop();
                            go({ line: `${k}${i}`, by });
                          },
                        })}
                  >
                    <rect
                      x={-0.26}
                      y={-0.26}
                      width={0.52}
                      height={0.52}
                      rx={0.16}
                    />
                    <Arrow dx={k === "r" ? by : 0} dy={k === "c" ? by : 0} />
                  </g>
                );
              }),
            )}
          </g>
          {hinted && mark !== null && (
            <rect
              key={hinted.n}
              class="shift-hint"
              x={isRow(hinted.line) ? 0 : mark}
              y={isRow(hinted.line) ? mark : 0}
              width={isRow(hinted.line) ? n : 1}
              height={isRow(hinted.line) ? 1 : n}
              rx={0.2}
            />
          )}
          {!review && (
            <rect
              class="shift-frame"
              x={frame.x + 0.02}
              y={frame.y + 0.02}
              width={0.96}
              height={0.96}
              rx={0.2}
            />
          )}
        </svg>
        <span class="sr-only" aria-live="polite">
          {revealed ? "" : words(s)}
        </span>
        <span class="sr-only" aria-live="polite">
          {review
            ? ""
            : t("shift.at", {
                row: String(frame.y + 1),
                col: String(frame.x + 1),
              })}
        </span>
      </div>
    </WithGoal>
  );
}
