import { type Board, spot } from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The pegs board's drawings, in cell units, shared by the view and the guide:
// the board in its outline, a hole, a peg, and the ring of a hole it can jump
// to.

/** Room around the holes, in cell units: the board's own rim. */
export const PAD = 0.2;

/** The viewBox of a board. */
export const viewOf = (b: Pick<Board, "w" | "h">) =>
  `${-PAD} ${-PAD} ${b.w + 2 * PAD} ${b.h + 2 * PAD}`;

/** The board: one shape, whatever its outline, with a round rim, and its
 * holes. */
export function Base({ b }: { b: Pick<Board, "w" | "h" | "open"> }) {
  const holes = b.open.flatMap((open, i) =>
    open ? { i, x: i % b.w, y: Math.floor(i / b.w) } : [],
  );
  const d = holes.map(({ x, y }) => `M${x} ${y}h1v1h-1z`).join("");
  return (
    <g class="pegs-base">
      <path class="pegs-base__edge" d={d} />
      <path class="pegs-base__top" d={d} />
      {holes.map(({ i, x, y }) => (
        <circle key={i} class="pegs-hole" cx={x + 0.5} cy={y + 0.5} r={0.17} />
      ))}
    </g>
  );
}

/** A peg, in its cell (0..1). */
export function Peg({ class: cls }: { class?: string }) {
  return (
    <g class={cls ? `pegs-peg ${cls}` : "pegs-peg"}>
      <circle cx={0.5} cy={0.5} r={0.34} />
      <path class="pegs-peg__shine" d="M0.29 0.47A0.22 0.22 0 0 1 0.47 0.29" />
    </g>
  );
}

/** The mark of hole `i`: a peg can jump there. */
export function Ring({ b, i }: { b: Board; i: number }) {
  const { x, y } = spot(b, i);
  return <circle class="pegs-ring" cx={x + 0.5} cy={y + 0.5} r={0.3} />;
}
