import type { ComponentChildren } from "preact";
import {
  BAR,
  barOf,
  DISC,
  heightOf,
  isSettled,
  PEG_TOP,
  PEGS,
  pegX,
  placeOf,
  type State,
  W,
  widthOf,
} from "./logic.ts";
import "./shapes.css";

// The hanoi board's drawings, in units (logic.ts), shared by the view and the
// guide: the pegs on their bar, a disc around its middle, the place a lifted
// disc can go to, and a small still picture.

const PEG = Array.from({ length: PEGS }, (_, i) => i);

/** The three pegs for `n` discs, on their bar. */
export const Pegs = ({ n }: { n: number }) => (
  <g class="hanoi-pegs">
    {PEG.map((p) => (
      <rect
        key={p}
        x={pegX(p) - 0.09}
        y={PEG_TOP}
        width={0.18}
        height={barOf(n) - PEG_TOP + 0.1}
        rx={0.09}
      />
    ))}
    <rect x={0.04} y={barOf(n)} width={W - 0.08} height={BAR} rx={0.14} />
  </g>
);

/** It stands as in the goal, and so does every larger disc. */
export const Tick = () => (
  <g class="hanoi-tick">
    <circle r={0.18} />
    <path d="M-0.080 0.010L-0.025 0.065L0.085 -0.055" />
  </g>
);

/** Disc `k` of `n`, from the smallest; its own color besides its width. */
export function Disc({
  k,
  n,
  children,
}: {
  k: number;
  n: number;
  children?: ComponentChildren;
}) {
  const w = widthOf(k, n);
  return (
    <g class={`hanoi-disc is-${k}`}>
      <rect
        x={-w / 2}
        y={0.03 - DISC / 2}
        width={w}
        height={DISC - 0.06}
        rx={0.2}
      />
      {children}
    </g>
  );
}

/** The outline of disc `k`, around its middle. */
export function Outlined({ k, n, cls }: { k: number; n: number; cls: string }) {
  const w = widthOf(k, n);
  return (
    <rect
      class={cls}
      x={0.04 - w / 2}
      y={0.07 - DISC / 2}
      width={w - 0.08}
      height={DISC - 0.14}
      rx={0.16}
    />
  );
}

/** A still board, for the goal and the guide. */
export function Picture({
  s,
  goal,
  top = PEG_TOP - 0.06,
  children,
}: {
  s: State;
  /** Ticks what stands as there. */
  goal?: State;
  /** Where the picture begins; 0 shows the air too. */
  top?: number;
  children?: ComponentChildren;
}) {
  const n = s.length;
  return (
    <svg
      class="hanoi-picture"
      viewBox={`0 ${top} ${W} ${heightOf(n) - top}`}
      aria-hidden="true"
    >
      <Pegs n={n} />
      {[...s].map((_, k) => {
        const { x, y } = placeOf(s, k);
        return (
          <g key={k} transform={`translate(${x} ${y})`}>
            <Disc k={k} n={n}>
              {goal && isSettled(s, goal, k) && <Tick />}
            </Disc>
          </g>
        );
      })}
      {children}
    </svg>
  );
}
