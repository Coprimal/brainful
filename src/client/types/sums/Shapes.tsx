import type { Rect } from "../../../core/rect.ts";
import "./shapes.css";

// The sums board's drawings, in cell units, shared by the view and the guide:
// a cell's digit, the outline of a rectangle, and the badge with its sum.

/** A cell's digit, centered in it (a cell spans 0..1). */
export function Digit({ n }: { n: string }) {
  return (
    <text
      class="sums__digit"
      x={0.5}
      y={0.52}
      text-anchor="middle"
      dominant-baseline="central"
      font-size={0.42}
    >
      {n}
    </text>
  );
}

/** The first outline's distance from its cells' edge, and each step in. */
const INSET = 0.07;
const STEP = 0.07;

/**
 * A rectangle's outline: the `i`th found (its hue), drawn `step` steps in so
 * that outlines side by side stay apart. Without `i`, a wrong one.
 */
export function Outline({
  r,
  i,
  step = 0,
}: {
  r: Rect;
  i?: number;
  step?: number;
}) {
  const inset = INSET + step * STEP;
  return (
    <rect
      class="sums__outline"
      data-hue={i === undefined ? "wrong" : i + 1}
      x={r.x + inset}
      y={r.y + inset}
      width={r.w - 2 * inset}
      height={r.h - 2 * inset}
      rx={0.2 - step * 0.03}
    />
  );
}

/** A sum on a badge that sits on a crossing of the grid lines, (x, y), where
 * it covers no digit. */
export function SumBadge({
  x,
  y,
  n,
  wrong,
  scale = 1,
}: {
  x: number;
  y: number;
  n: number;
  wrong?: boolean;
  scale?: number;
}) {
  const w = 0.24 + 0.15 * String(n).length;
  return (
    <g
      class="sums__badge"
      data-wrong={wrong ? "" : undefined}
      transform={`translate(${x} ${y}) scale(${scale})`}
    >
      <rect x={-w / 2} y={-0.19} width={w} height={0.38} rx={0.19} />
      <text
        y={0.01}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={0.26}
      >
        {n}
      </text>
    </g>
  );
}

/** What is to be found: the target, then a dot for each rectangle, in its hue
 * once found. */
export function Goal({
  label,
  target,
  total,
  dot,
}: {
  label: string;
  target: number;
  total: number;
  /** Attributes of dot i. */
  dot: (i: number) => Record<string, unknown>;
}) {
  return (
    <div class="sums__goal">
      <p class="sums__target" dir="auto">
        <span class="sums__target-label">{label}</span>
        <strong class="sums__target-num">{target}</strong>
      </p>
      <span class="sums__dots" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} class="sums__dot" data-hue={i + 1} {...dot(i)} />
        ))}
      </span>
    </div>
  );
}
