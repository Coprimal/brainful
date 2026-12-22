import type { ComponentChildren } from "preact";
import "./shapes.css";

// The link board's drawings, in cell units, shared by the view and the guide:
// a pair's dot with its mark, and the group that gives a line its color.

/** A mark per pair, about 2 wide around 0, so that color is not the only
 * sign: disc, square, triangle, diamond, plus, star, heart, bar. */
const MARKS = [
  "M0-.85A.85.85 0 1 0 0 .85A.85.85 0 1 0 0-.85Z",
  "M-.8-.8H.8V.8H-.8Z",
  "M0-.95L.98.78H-.98Z",
  "M0-1.1L1.1 0L0 1.1L-1.1 0Z",
  "M-.32-1H.32V-.32H1V.32H.32V1H-.32V.32H-1V-.32H-.32Z",
  "M0-1.15L.31-.38L1.12-.32L.5.21L.69 1L0 .57L-.69 1L-.5.21L-1.12-.32L-.31-.38Z",
  "M0 1C-1.5-.1-1.1-1-.52-1C-.2-1 0-.75 0-.55C0-.75.2-1 .52-1C1.1-1 1.5-.1 0 1Z",
  "M-1.05-.36H1.05V.36H-1.05Z",
];

/** Pair i's dot, centered in its cell (a cell spans 0..1). */
export function PairDot({ i, class: cls = "" }: { i: number; class?: string }) {
  return (
    <g class={`link__dot ${cls}`} data-pair={i + 1}>
      <circle cx={0.5} cy={0.5} r={0.32} />
      <path d={MARKS[i]} transform="translate(.5 .5) scale(.155)" />
    </g>
  );
}

/** Gives the path drawn inside it the color of pair i. */
export function PairInk({
  i,
  held,
  children,
}: {
  i: number;
  held?: boolean;
  children: ComponentChildren;
}) {
  return (
    <g class="link__line" data-pair={i + 1} data-held={held ? "" : undefined}>
      {children}
    </g>
  );
}
