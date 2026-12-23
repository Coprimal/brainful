import type { Side } from "../../../core/types/sight-sim.ts";
import "./shapes.css";

// What the board and the guide draw, in cell units: the three shapes, the
// note for an empty cell, and a shape at the edge on a tile whose tip points
// into the board.

const D: Record<string, string> = {
  a: "M0.5 0.23A0.27 0.27 0 0 1 0.5 0.77A0.27 0.27 0 0 1 0.5 0.23Z",
  b: "M0.27 0.27H0.73V0.73H0.27Z",
  c: "M0.5 0.24L0.78 0.73H0.22Z",
};

export const Shape = ({ s }: { s: string }) => (
  <path class="sight-shape" data-shape={s} d={D[s]} />
);

export const Note = () => (
  <path class="sight-note" d="M0.4 0.4L0.6 0.6M0.6 0.4L0.4 0.6" />
);

/** The middle of the tile, from the middle of the cell it stands beside. */
const OUT = 0.92;
const PLACE: Record<Side, { x: number; y: number; turn: number }> = {
  left: { x: -OUT, y: 0, turn: 0 },
  top: { x: 0, y: -OUT, turn: 90 },
  right: { x: OUT, y: 0, turn: 180 },
  bottom: { x: 0, y: OUT, turn: 270 },
};

/** A shape seen from `side`, for the row or column `at` of `n`. */
export function EdgeShape({
  side,
  at,
  n,
  s,
  state = "open",
}: {
  side: Side;
  at: number;
  n: number;
  s: string;
  state?: "open" | "met" | "broken";
}) {
  const p = PLACE[side];
  const across = side === "left" || side === "right";
  const line = side === "left" || side === "top" ? 0 : n - 1;
  const x = (across ? line : at) + 0.5 + p.x;
  const y = (across ? at : line) + 0.5 + p.y;
  // The shape sits a little further out, clear of the tip.
  const inner = { x: 0.03 * Math.sign(p.x), y: 0.03 * Math.sign(p.y) };
  return (
    <g class="sight-edge" data-state={state} transform={`translate(${x} ${y})`}>
      <path
        class="sight-edge__tile"
        transform={`rotate(${p.turn})`}
        d="M-0.2 -0.3H0.14Q0.24 -0.3 0.24 -0.2V-0.15L0.35 -0.03Q0.37 0 0.35 0.03L0.24 0.15V0.2Q0.24 0.3 0.14 0.3H-0.2Q-0.3 0.3 -0.3 0.2V-0.2Q-0.3 -0.3 -0.2 -0.3Z"
      />
      <g
        transform={`translate(${-0.36 + inner.x} ${-0.36 + inner.y}) scale(0.72)`}
      >
        <Shape s={s} />
      </g>
    </g>
  );
}
