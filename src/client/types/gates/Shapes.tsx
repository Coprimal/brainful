import { useEffect, useState } from "preact/hooks";
import type { Maze } from "../../../core/types/maze-sim.ts";
import { at, type Bump, Shaker } from "../../board/MazePieces";
import { prefersStill } from "../../help/script";
import { type Gate, gateAt } from "./logic.ts";
import "./shapes.css";

// What a clock adds to the maze board (board/MazePieces.tsx), for the view and
// the guide, in cell units: the clock itself, gates (a wooden frame, metal bars
// in it while shut) and hourglasses. Their numbers are drawn apart (ClockMarks),
// over the path and the walker.

/** How tall the digits are, as a share of the font size. */
const CAP = 0.74;

/** A number or a gate's label, its middle on (x, y). */
const Num = (props: { x: number; y: number; size: number; text: string }) => (
  <text
    class="gates-num"
    x={props.x}
    y={props.y + (CAP / 2) * props.size}
    font-size={props.size}
  >
    {props.text}
  </text>
);

/** The round face of the clock, also on an hourglass: `n` is what it shows. */
export function Face(props: { cx: number; cy: number; r: number; n: number }) {
  const { cx, cy, r, n } = props;
  return (
    <g class="gates-face">
      <circle class="gates-face__ring" cx={cx} cy={cy} r={r * 0.93} />
      <circle
        class="gates-face__marks"
        cx={cx}
        cy={cy}
        r={r * 0.8}
        pathLength={r > 0.4 ? 12 : 4}
      />
      <Num x={cx} y={cy} size={r * (n > 99 ? 0.8 : 1.15)} text={String(n)} />
    </g>
  );
}

/** What the clock shows on its way to `n`: it runs there when that is far. */
function useRun(n: number): number {
  const [shown, setShown] = useState(n);
  const isNear = Math.abs(n - shown) <= 1 || prefersStill();
  useEffect(() => {
    if (isNear) return setShown(n);
    // Slower toward the end.
    const by = Math.ceil(Math.abs(n - shown) / 4) * Math.sign(n - shown);
    const timer = setTimeout(() => setShown(shown + by), 30);
    return () => clearTimeout(timer);
  }, [n, shown, isNear]);
  return isNear ? n : shown;
}

/** The clock beside a board. */
export function Clock({ n }: { n: number }) {
  return (
    <svg
      class="gates-clock"
      viewBox="0 0 1 1"
      aria-hidden="true"
      focusable="false"
    >
      <Face cx={0.5} cy={0.5} r={0.49} n={useRun(n)} />
    </svg>
  );
}

/** A gate without its numbers: bars fill it while it is shut. */
export function GateTile({ isOpen }: { isOpen: boolean }) {
  return (
    <g class={isOpen ? "gates-gate is-open" : "gates-gate"}>
      <g class="gates-gate__bars">
        <rect x={0.08} y={0.08} width={0.84} height={0.84} />
        <path d="M0.24 0.08V0.92M0.41 0.08V0.92M0.59 0.08V0.92M0.76 0.08V0.92M0.08 0.3H0.92M0.08 0.56H0.92" />
      </g>
      <rect
        class="gates-gate__frame"
        x={0.07}
        y={0.07}
        width={0.86}
        height={0.86}
        rx={0.1}
      />
    </g>
  );
}

/** On a gate: when it is open, and in the corner the steps until it changes. */
export function GateMarks({ gate }: { gate: Gate }) {
  const { label, left } = gate;
  const w = Math.min(0.96, 0.12 + 0.23 * label.length);
  const badge = (left ?? 0) > 9 ? 0.56 : 0.38;
  return (
    <g class="gates-gate-marks">
      <rect
        class="gates-gate__plate"
        x={0.5 - w / 2}
        y={0.63}
        width={w}
        height={0.35}
        rx={0.07}
      />
      <Num x={0.5} y={0.805} size={0.33} text={label} />
      {left !== null && (
        <g class="gates-gate__left">
          <rect
            x={0.99 - badge}
            y={0.01}
            width={badge}
            height={0.38}
            rx={0.19}
          />
          <Num x={0.99 - badge / 2} y={0.2} size={0.31} text={String(left)} />
        </g>
      )}
    </g>
  );
}

/** An hourglass without its number, at the left of its cell. */
export function Glass() {
  return (
    <g class="gates-glass">
      <path
        class="gates-glass__bulbs"
        d="M-0.14 -0.29C-0.14 -0.1 -0.03 -0.08 -0.03 0S-0.14 0.1 -0.14 0.29H0.14C0.14 0.1 0.03 0.08 0.03 0S0.14 -0.1 0.14 -0.29Z"
      />
      <path
        class="gates-glass__sand"
        d="M-0.09 -0.14H0.09L0 -0.02ZM-0.12 0.27C-0.1 0.1 0.1 0.1 0.12 0.27Z"
      />
      <path class="gates-glass__caps" d="M-0.18 -0.31H0.18M-0.18 0.31H0.18" />
    </g>
  );
}

/** Where an hourglass and the number on it stand in their cell. */
const GLASS_X = 0.24;
const GLASS_FACE = { cx: 0.7, cy: 0.5, r: 0.28 };

/** The number an hourglass sets, on the clock's own face. */
export const GlassMark = ({ n }: { n: number }) => (
  <Face {...GLASS_FACE} n={n} />
);

/** An hourglass in its cell; turned over anew for each `turn`, 0 for none. */
export const GlassTile = ({ turn = 0 }: { turn?: number }) => (
  <g transform={`translate(${GLASS_X} 0.5)`}>
    <g key={turn} class={turn > 0 ? "gates-turn is-on" : "gates-turn"}>
      <Glass />
    </g>
  </g>
);

/**
 * The gates as they are at `clock`, and the hourglasses. `bump` may be at a
 * gate, which shakes; `turned` is the hourglass stepped onto (keyed by `n`, so
 * each time anew).
 */
export function ClockPieces({
  maze,
  clock,
  turned,
  bump,
}: {
  maze: Maze;
  clock: number;
  turned: { i: number; n: number };
  bump?: Bump | null;
}) {
  return (
    <g class="gates-pieces">
      {maze.set.map((n, i) => {
        const gate = gateAt(maze, i, clock);
        if (!gate && n < 0) return null;
        return (
          <g key={i} transform={at(maze, i)}>
            {gate ? (
              <Shaker i={i} bump={bump}>
                <GateTile isOpen={gate.isOpen} />
              </Shaker>
            ) : (
              <GlassTile turn={turned.i === i ? turned.n : 0} />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** The numbers of the clock's pieces, over all else on the board. */
export function ClockMarks({ maze, clock }: { maze: Maze; clock: number }) {
  return (
    <g class="gates-marks">
      {maze.set.map((n, i) => {
        const gate = gateAt(maze, i, clock);
        if (!gate && n < 0) return null;
        return (
          <g key={i} transform={at(maze, i)}>
            {gate ? <GateMarks gate={gate} /> : <GlassMark n={n} />}
          </g>
        );
      })}
    </g>
  );
}
