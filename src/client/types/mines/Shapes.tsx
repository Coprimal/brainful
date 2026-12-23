import type { ComponentChildren } from "preact";
import "./shapes.css";

// The drawings of the mines board, each in a cell of its own (0..1). The board
// (View.tsx) and How to play (Guide.tsx) share them. No text but the numbers.

/** The lid of a closed cell. */
export const Lid = ({ class: cls = "" }: { class?: string }) => (
  <rect
    class={`mines-lid ${cls}`}
    x={0.05}
    y={0.05}
    width={0.9}
    height={0.9}
    rx={0.13}
  />
);

/** How many mines an open cell has around it; nothing for none. */
export const Num = ({ n }: { n: number }) =>
  n > 0 ? (
    <text class={`mines-num mines-num--${n}`} x={0.5} y={0.52}>
      {n}
    </text>
  ) : null;

export const Flag = ({ class: cls = "" }: { class?: string }) => (
  <g class={`mines-flag ${cls}`}>
    <path class="mines-flag__cloth" d="M0.390 0.250L0.720 0.375L0.390 0.500Z" />
    <path class="mines-flag__pole" d="M0.390 0.230V0.770M0.270 0.770H0.510" />
  </g>
);

export const Mine = () => (
  <g class="mines-mine">
    <path
      class="mines-mine__fuse"
      d="M0.625 0.385C0.660 0.290 0.720 0.270 0.780 0.290"
    />
    <circle class="mines-mine__spark" cx={0.8} cy={0.27} r={0.065} />
    <rect
      class="mines-mine__body"
      x={0.525}
      y={0.31}
      width={0.17}
      height={0.12}
      rx={0.03}
      transform="rotate(32 0.61 0.37)"
    />
    <circle class="mines-mine__body" cx={0.46} cy={0.59} r={0.235} />
    <path
      class="mines-mine__shine"
      d="M0.330 0.570A0.140 0.140 0 0 1 0.430 0.460"
    />
  </g>
);

/** The cell of a mine just opened. */
export const Hit = () => (
  <>
    <rect class="mines-hit" width={1} height={1} />
    <Mine />
  </>
);

/** A few cells with their lines and a frame, for the strips of How to play. */
export function Patch(p: {
  w: number;
  h: number;
  children: ComponentChildren;
}) {
  const xs = Array.from({ length: p.w - 1 }, (_, i) => i + 1);
  const ys = Array.from({ length: p.h - 1 }, (_, i) => i + 1);
  return (
    <svg
      viewBox={`-0.03 -0.03 ${p.w + 0.06} ${p.h + 0.06}`}
      style={{ "--rows": p.h }}
      aria-hidden="true"
    >
      <rect class="mines-ground" width={p.w} height={p.h} rx={0.16} />
      <path
        class="mines-lines"
        d={[
          ...xs.map((x) => `M${x} 0V${p.h}`),
          ...ys.map((y) => `M0 ${y}H${p.w}`),
        ].join("")}
      />
      {p.children}
      <rect class="mines-frame" width={p.w} height={p.h} rx={0.16} />
    </svg>
  );
}

/** Its children in cell (x, y). */
export const At = (p: {
  x: number;
  y: number;
  children: ComponentChildren;
}) => <g transform={`translate(${p.x} ${p.y})`}>{p.children}</g>;
