import type { ComponentChildren } from "preact";
import type { Die as Faces } from "../../../core/types/roll-sim.ts";
import "./shapes.css";

// The die's board drawn in cell units (a cell spans 0..1), shared by the view
// and the guide. The die is seen from above: its top is the light square in
// the middle, its four sides are the edges round it, each with its number, so
// nothing about it has to be remembered.

/** Puts its children on cell `i` of a board `w` wide; moves glide there. */
export function At({
  i,
  w,
  children,
}: {
  i: number;
  w: number;
  children: ComponentChildren;
}) {
  return (
    <g
      class="roll-at"
      style={{ transform: `translate(${i % w}px, ${Math.floor(i / w)}px)` }}
    >
      {children}
    </g>
  );
}

/** Where each number lies; the one below is not drawn. */
const sideOf = (n: number, { top, north, east }: Faces) =>
  n === top
    ? "top"
    : n === north
      ? "north"
      : n === 7 - north
        ? "south"
        : n === east
          ? "east"
          : n === 7 - east
            ? "west"
            : null;

/** `hot`: the numbers to look at (the guide only). */
export function Die({ die, hot }: { die: Faces; hot?: readonly number[] }) {
  // Always 1 to 6 in this order, so a number keeps its element and glides
  // from a side to the top when the die rolls.
  const faces = [1, 2, 3, 4, 5, 6].map((n) => ({ n, side: sideOf(n, die) }));
  return (
    <g class="roll-die">
      <rect
        class="roll-die__body"
        x={0.06}
        y={0.06}
        width={0.88}
        height={0.88}
        rx={0.15}
      />
      <path
        class="roll-die__edges"
        d="M0.11 0.11L0.28 0.28M0.89 0.11L0.72 0.28M0.11 0.89L0.28 0.72M0.89 0.89L0.72 0.72"
      />
      {faces.map(
        ({ n, side }) =>
          side && (
            <g key={n} class={`roll-plate is-${side}`}>
              <rect x={-0.22} y={-0.22} width={0.44} height={0.44} rx={0.08} />
            </g>
          ),
      )}
      {faces.map(
        ({ n, side }) =>
          side && (
            <g key={n} class={`roll-num is-${side}`}>
              <text class={hot?.includes(n) ? "is-hot" : undefined}>{n}</text>
            </g>
          ),
      )}
    </g>
  );
}

const TICK = "M-0.13 0.01L-0.03 0.11L0.15 -0.1";

/** A marked cell: the number it asks for, or a check once it is met. */
export function Mark({ n, met }: { n: number; met: boolean }) {
  return (
    <g class={met ? "roll-mark is-met" : "roll-mark"}>
      <rect x={0.13} y={0.13} width={0.74} height={0.74} rx={0.16} />
      {met ? (
        <path transform="translate(0.5 0.5)" d={TICK} />
      ) : (
        <text x={0.5} y={0.5}>
          {n}
        </text>
      )}
    </g>
  );
}

/** The mark under the die, told at the die's corner: its number, or a check. */
export function Chip({ n, met }: { n: number; met: boolean }) {
  return (
    <g class={met ? "roll-chip is-met" : "roll-chip"}>
      <circle cx={0.85} cy={0.15} r={0.14} />
      {met ? (
        <path transform="translate(0.845 0.15) scale(0.58)" d={TICK} />
      ) : (
        <text x={0.85} y={0.15}>
          {n}
        </text>
      )}
    </g>
  );
}
