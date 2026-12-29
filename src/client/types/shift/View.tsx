import type { RefObject } from "preact";
import { useId, useMemo, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { isArrow, spot, step } from "../../board/moves.ts";
import { Outline, PAD } from "../../board/Outline";
import { type Point, useBoardPointer } from "../../board/pointer";
import { boardSize } from "../../board/size";
import { Picture, Tiles } from "../../board/tiles";
import { cellsOf, fold, snap } from "../../board/turns.ts";
import { useTurns } from "../../board/useTurns.ts";
import { WithGoal } from "../../board/WithGoal";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { boardOf, isRow, lineOf, type PictureData } from "./logic.ts";
import { Arrow, Line } from "./Shapes.tsx";
import "./view.css";

// The shift board: drag a row or a column (it follows the finger, and what
// leaves on one side comes back on the other), or tap an arrow at its end.

addMessages({
  en: {
    "shift.board":
      "Shifting Rows board. Arrow keys move the frame; with Shift they push its row or column. Backspace takes the last push back.",
    "shift.at": "row {row}, column {col}",
    "shift.r": "Push row {i} right",
    "shift.l": "Push row {i} left",
    "shift.d": "Push column {i} down",
    "shift.u": "Push column {i} up",
  },
  vi: {
    "shift.board":
      "Bàn Dịch hàng. Phím mũi tên để di chuyển khung; giữ Shift để đẩy hàng hoặc cột của khung. Backspace để lùi lại một lần đẩy.",
    "shift.at": "hàng {row}, cột {col}",
    "shift.r": "Đẩy hàng {i} sang phải",
    "shift.l": "Đẩy hàng {i} sang trái",
    "shift.d": "Đẩy cột {i} xuống",
    "shift.u": "Đẩy cột {i} lên",
  },
});

/** Room for the arrows around the cells, in cell units: for a finger 40px. */
const edgeNow = () => (matchMedia("(pointer: coarse)").matches ? 0.98 : 0.72);
/** One cell of the goal's picture, in px. */
const GOAL_CELL = 21;
/** A drag has chosen its line after this much, in cells. */
const CHOOSE = 0.12;

const WAYS = [
  { k: "r", by: 1, word: "shift.r" },
  { k: "r", by: -1, word: "shift.l" },
  { k: "c", by: 1, word: "shift.d" },
  { k: "c", by: -1, word: "shift.u" },
] as const;

export default function ShiftView(props: ViewProps) {
  const { data } = props.level;
  const b = useMemo(() => boardOf(data as PictureData), [data]);
  const { n } = b;
  const cells = useMemo(() => cellsOf(n), [n]);
  const t = useT();
  const [edge] = useState(edgeNow);
  const clip = useId();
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
  const play = useTurns(b, props, { drop, onReset: () => setAt(0) });
  const { s, going, hinted, review, words, ended, go } = play;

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
    pad: edge,
    enabled: !review,
    onDown: ({ x, y }, kind, p) => {
      drop();
      if (ended()) return;
      play.calm();
      setAt(y * n + x);
      // The board's rim still takes hold of a line; the arrows lie past it.
      const side = (v: number) => (v < -PAD ? -1 : v > n + PAD ? 1 : 0);
      const [sx, sy] = [side(p.x), side(p.y)];
      if (sx === 0 && sy === 0) grip.current = { x, y, from: p };
      else if (sx === 0 || sy === 0) {
        tick(kind);
        go(sx === 0 ? { on: `c${x}`, by: sy } : { on: `r${y}`, by: sx });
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
      if (by === 0 || !go({ on: line, by }, d - k))
        play.fly(line, by === 0 ? d - k : d % n);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    rootRef.current?.setAttribute("data-kbd", "");
    if (e.key === "Backspace") {
      e.preventDefault();
      drop();
      play.undo();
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
    go({ on: across ? `r${y}` : `c${x}`, by });
  };

  const line = held ?? going?.on;
  const { cell } = boardSize(n, n, Number.POSITIVE_INFINITY);
  const frame = spot(cells, at);
  const mark = hinted && Number(hinted.on[1]);
  return (
    <WithGoal
      alt={words(b.goal)}
      width={(n + 2 * PAD) * GOAL_CELL}
      picture={<Picture n={n} s={b.goal} />}
    >
      <div
        class={`shift${play.shake.class}`}
        onAnimationEnd={play.shake.onAnimationEnd}
      >
        <svg
          ref={rootRef}
          class="bf-grid shift-board"
          viewBox={`${-edge} ${-edge} ${n + 2 * edge} ${n + 2 * edge}`}
          style={{ maxWidth: `${Math.round((n + 2 * edge) * cell)}px` }}
          role="application"
          aria-label={t("shift.board")}
          tabindex={review ? undefined : 0}
          data-state={review ? "review" : "play"}
          data-held={held ? "" : undefined}
          onKeyDown={review ? undefined : onKeyDown}
          onPointerDown={(e) => e.currentTarget.setAttribute("data-kbd", "off")}
          onFocusOut={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              e.currentTarget.removeAttribute("data-kbd");
          }}
        >
          <Outline b={cells} />
          <clipPath id={clip}>
            <rect width={n} height={n} />
          </clipPath>
          <g class="shift-cells" clip-path={`url(#${clip})`}>
            <Tiles n={n} s={s} but={line ? lineOf(n, line) : []} />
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
                const out = by > 0 ? n + (PAD + edge) / 2 : -(PAD + edge) / 2;
                const [w, h] = k === "r" ? [edge - PAD, 1] : [1, edge - PAD];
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
                            go({ on: `${k}${i}`, by });
                          },
                        })}
                  >
                    <rect
                      class="shift-press__hit"
                      x={-w / 2}
                      y={-h / 2}
                      width={w}
                      height={h}
                    />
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
              x={isRow(hinted.on) ? 0 : mark}
              y={isRow(hinted.on) ? mark : 0}
              width={isRow(hinted.on) ? n : 1}
              height={isRow(hinted.on) ? 1 : n}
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
          {props.revealed ? "" : words(s)}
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
