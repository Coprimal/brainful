import type { ComponentChildren } from "preact";
import type { NumberState } from "./logic.ts";
import "./shapes.css";

// The fleet board's drawings, shared by the view and the guide, in cell units
// (a cell spans 0..1): the sea under a cell, a ship's part that grows into the
// ship cells beside it, a number, and the wave of the player's note.

/** The room between a hull and its cell's edge. */
const IN = 0.14;
const WIDE = 1 - 2 * IN;

/** The tint under a cell known to be water: a number's, or a marked one. For
 * the Grid's children, so it stays under the border. */
export function Sea(props: {
  x: number;
  y: number;
  wrong?: boolean;
  "data-after"?: string;
  "data-during"?: string;
}) {
  const { x, y, wrong, ...rest } = props;
  return (
    <rect
      class={wrong ? "fleet-sea is-wrong" : "fleet-sea"}
      x={x + 0.02}
      y={y + 0.02}
      width={0.96}
      height={0.96}
      {...rest}
    />
  );
}

/**
 * One cell of a ship. `right` and `down`: the ship goes on there; the bar
 * between the two is drawn here, under the next cell's own part.
 */
export function Hull(props: {
  right?: boolean;
  down?: boolean;
  class?: string;
}) {
  const { right, down, class: cls } = props;
  return (
    <g class={cls ? `fleet-hull ${cls}` : "fleet-hull"}>
      <rect x={IN} y={IN} width={WIDE} height={WIDE} rx={WIDE / 2} />
      {right && <rect x={0.5} y={IN} width={1} height={WIDE} />}
      {down && <rect x={IN} y={0.5} width={WIDE} height={1} />}
      <circle class="fleet-hull__port" cx={0.5} cy={0.5} r={0.11} />
    </g>
  );
}

/** A whole ship lying down, `length` cells long (the list, the guide). */
export function Ship({ length }: { length: number }) {
  return (
    <>
      {Array.from({ length }, (_, x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <Hull right={x < length - 1} />
        </g>
      ))}
    </>
  );
}

export function Count(props: { n: number; state?: NumberState }) {
  const { n, state = "open" } = props;
  return (
    <text
      class={`fleet-count is-${state}`}
      x={0.5}
      y={0.68}
      font-size={0.5}
      text-anchor="middle"
    >
      {n}
    </text>
  );
}

/** The player's note "no ship here". */
export function Wave() {
  return (
    <path
      class="fleet-wave"
      d="M0.26 0.5Q0.34 0.4 0.42 0.5T0.58 0.5T0.74 0.5"
    />
  );
}

/** A small picture of some cells, for the guide's strips. */
export function Patch(props: {
  w: number;
  h: number;
  children: ComponentChildren;
}) {
  const { w, h } = props;
  const lines = [
    ...Array.from({ length: w - 1 }, (_, i) => `M${i + 1} 0V${h}`),
    ...Array.from({ length: h - 1 }, (_, i) => `M0 ${i + 1}H${w}`),
  ];
  return (
    <svg
      viewBox={`-0.04 -0.04 ${w + 0.08} ${h + 0.08}`}
      aria-hidden="true"
      focusable="false"
    >
      <rect class="bf-bg" width={w} height={h} rx={0.16} />
      <path class="fleet-lines" d={lines.join("")} />
      <rect class="bf-outline" width={w} height={h} rx={0.16} />
      {props.children}
    </svg>
  );
}
