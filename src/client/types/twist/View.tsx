import type { RefObject } from "preact";
import { useMemo, useRef, useState } from "preact/hooks";
import { tick } from "../../board/haptic";
import { isArrow, step } from "../../board/moves.ts";
import { Outline, PAD } from "../../board/Outline";
import { type Point, useBoardPointer } from "../../board/pointer";
import { boardSize } from "../../board/size";
import { Picture, Tiles } from "../../board/tiles";
import { cellsOf, fold, snap } from "../../board/turns.ts";
import { useTurns } from "../../board/useTurns.ts";
import { WithGoal } from "../../board/WithGoal";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  blockOf,
  blocksOf,
  boardOf,
  dotOf,
  type Grip,
  grab,
  isTap,
  type PictureData,
  pull,
} from "./logic.ts";
import { Block, Dot, Frame, toDot } from "./Shapes.tsx";
import "./view.css";

// The twist board: tap a dot and its four cells turn clockwise, or drag round
// it (the block follows the finger) to turn it either way.

addMessages({
  en: {
    "twist.board":
      "Turning Blocks board. Arrow keys move the frame from block to block; Enter turns the block clockwise, Shift and Enter the other way. Backspace takes the last turn back.",
    "twist.at": "block {row}, {col}",
    "twist.turn": "Turn block {row}, {col} clockwise",
  },
  vi: {
    "twist.board":
      "Bàn Xoay khối. Phím mũi tên để chuyển khung sang khối khác; Enter để xoay theo chiều kim đồng hồ, Shift và Enter để xoay ngược lại. Backspace để lùi lại một lần xoay.",
    "twist.at": "khối {row}, {col}",
    "twist.turn": "Xoay khối {row}, {col} theo chiều kim đồng hồ",
  },
});

/** Room around the cells for the corners of a block that turns. */
const EDGE = 0.45;
/** One cell of the goal's picture, in px. */
const GOAL_CELL = 21;
/** Turns that bring a block back. */
const ROUND = 4;

const rotate = (by: number) => `rotate(${by * 90}deg)`;

export default function TwistView(props: ViewProps) {
  const { data } = props.level;
  const b = useMemo(() => boardOf(data as PictureData), [data]);
  const { n } = b;
  const cells = useMemo(() => cellsOf(n), [n]);
  const blocks = useMemo(() => blocksOf(n), [n]);
  const t = useT();
  // The block the keys are on.
  const [at, setAt] = useState(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The press on a block; `held` once the block follows the finger.
  const grip = useRef<Grip | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const drag = useRef<SVGGElement>(null);

  const drop = () => {
    grip.current = null;
    setPressed(null);
    setHeld(false);
  };
  const play = useTurns(b, props, {
    drop,
    onReset: () => setAt(0),
    even: true,
  });
  const { s, going, hinted, review, words, ended, go } = play;

  const track = (p: Point) => {
    if (!grip.current) return;
    const g = pull(grip.current, p);
    grip.current = g;
    setHeld(g.held);
    if (drag.current) drag.current.style.transform = rotate(g.spin.by);
  };

  useBoardPointer(rootRef, {
    cols: n,
    rows: n,
    pad: EDGE,
    enabled: !review,
    onDown: (_cell, kind, p) => {
      drop();
      if (ended()) return;
      play.calm();
      const g = grab(n, p);
      const { block } = g;
      grip.current = g;
      setPressed(block);
      tick(kind);
      setAt(blocks.indexOf(block));
    },
    onEnter: (_c, _kind, p) => track(p),
    onTrack: track,
    onUp: () => {
      const g = grip.current;
      drop();
      if (!g) return;
      const { block, spin: way } = g;
      if (isTap(g)) go({ on: block, by: 1 });
      if (!g.held) return;
      const k = snap(way.by);
      const by = fold(ROUND, k);
      if (by === 0 || !go({ on: block, by }, way.by - k))
        play.fly(block, by === 0 ? way.by - k : way.by);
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
    const turn = e.key === "Enter" || e.key === " ";
    if (!turn && !isArrow(e.key)) return;
    e.preventDefault();
    if (ended()) return;
    if (!turn) {
      // Enter and Space reach the board only when it has the focus.
      rootRef.current?.focus({ preventScroll: true });
      setAt(step(cellsOf(n - 1), at, e.key));
      return;
    }
    if (e.repeat) return;
    drop();
    go({ on: blocks[at] ?? "00", by: e.shiftKey ? -1 : 1 });
  };

  const apart = held ? pressed : going?.on;
  const where = (block: string) => ({
    row: String(Number(block[0]) + 1),
    col: String(Number(block[1]) + 1),
  });
  const { cell } = boardSize(n, n, Number.POSITIVE_INFINITY);
  const frame = blocks[at] ?? "00";
  return (
    <WithGoal
      alt={words(b.goal)}
      width={(n + 2 * PAD) * GOAL_CELL}
      picture={<Picture n={n} s={b.goal} even />}
    >
      <div
        class={`twist${play.shake.class}`}
        onAnimationEnd={play.shake.onAnimationEnd}
      >
        <svg
          ref={rootRef}
          class="bf-grid twist-board"
          viewBox={`${-EDGE} ${-EDGE} ${n + 2 * EDGE} ${n + 2 * EDGE}`}
          style={{ maxWidth: `${Math.round((n + 2 * EDGE) * cell)}px` }}
          role="application"
          aria-label={t("twist.board")}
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
          <Tiles n={n} s={s} but={apart ? blockOf(n, apart) : []} even />
          {apart && (
            <g transform={toDot(apart)}>
              {held ? (
                <g
                  key="held"
                  ref={drag}
                  class="twist-held"
                  style={{ transform: rotate(grip.current?.spin.by ?? 0) }}
                >
                  <Block n={n} s={s} block={apart} />
                </g>
              ) : (
                <g
                  key={going?.n}
                  class="twist-fly"
                  style={{ "--from": rotate(going?.from ?? 0) }}
                >
                  <Block n={n} s={s} block={apart} />
                </g>
              )}
            </g>
          )}
          {blocks.map((block) => {
            const { x, y } = dotOf(block);
            // The cells nearest to this dot: where a tap turns this block.
            const [x0, x1] = [x === 1 ? 0 : x - 0.5, x === n - 1 ? n : x + 0.5];
            const [y0, y1] = [y === 1 ? 0 : y - 0.5, y === n - 1 ? n : y + 0.5];
            const own = block === apart;
            return (
              <g
                key={block}
                class={`twist-spot${own ? " is-own" : apart ? " is-under" : ""}`}
                {...(review
                  ? {}
                  : {
                      role: "button",
                      tabindex: -1,
                      "aria-label": t("twist.turn", where(block)),
                      // Pointers turn in onUp; this is for a click without
                      // one, as screen readers make.
                      onClick: (e: MouseEvent) => {
                        if (e.detail !== 0 || ended()) return;
                        drop();
                        go({ on: block, by: 1 });
                      },
                    })}
              >
                <rect
                  class="twist-area"
                  x={x0}
                  y={y0}
                  width={x1 - x0}
                  height={y1 - y0}
                />
                <g transform={toDot(block)}>
                  <Frame
                    class={`twist-frame${pressed === block && !held ? " is-on" : ""}`}
                  />
                  {/* The others go while a block turns over them. */}
                  <g key={own || held ? "" : going?.n}>
                    <Dot />
                  </g>
                </g>
              </g>
            );
          })}
          {hinted && (
            <g key={hinted.n} transform={toDot(hinted.on)}>
              <Frame class="twist-hint" />
            </g>
          )}
          {!review && (
            <g transform={toDot(frame)}>
              <Frame class="twist-key" />
            </g>
          )}
        </svg>
        <span class="sr-only" aria-live="polite">
          {props.revealed ? "" : words(s)}
        </span>
        <span class="sr-only" aria-live="polite">
          {review ? "" : t("twist.at", where(frame))}
        </span>
      </div>
    </WithGoal>
  );
}
