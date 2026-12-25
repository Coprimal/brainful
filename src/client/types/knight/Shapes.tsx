import { EYE, FOOT, HEAD, MANE } from "../../board/chessmen.ts";
import { mixStyle } from "../../board/pathStyle.ts";
import { type Board, innerHoles, spot } from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The knight board's drawings, in cell units, shared by the view and the
// guide: a square, what the walk leaves on it, the mark of a jump, and the
// knight.

/** Room around the board, in cell units (keep equal to PAD in pointer.ts). */
export const PAD = 0.05;

/** The viewBox of a board. */
export const viewOf = (b: Board) =>
  `${-PAD} ${-PAD} ${b.w + 2 * PAD} ${b.h + 2 * PAD}`;

const tile = (b: Board, i: number) => {
  const { x, y } = spot(b, i);
  return { x: x + 0.03, y: y + 0.03, width: 0.94, height: 0.94, rx: 0.13 };
};

/** Square i. All look alike: a chessboard's two colors would seem to mean
 * something in this game. */
export function Square({ b, i }: { b: Board; i: number }) {
  return <rect class="knight-sq" {...tile(b, i)} />;
}

/** The holes inside the board, filled like a wall. */
export function Holes({ b }: { b: Board }) {
  return (
    <>
      {innerHoles(b).map((i) => (
        <rect key={i} class="knight-hole" {...tile(b, i)} />
      ))}
    </>
  );
}

/** The tint of a square the knight has been on as number `step` (from 0). It
 * runs along the walk, as every path's color does. */
export function Been({ b, i, step }: { b: Board; i: number; step: number }) {
  return (
    <rect
      class="knight-been"
      style={mixStyle(step, b.size - 1)}
      {...tile(b, i)}
    />
  );
}

/** Its number, once the knight has left. */
export function Count({ b, i, step }: { b: Board; i: number; step: number }) {
  const { x, y } = spot(b, i);
  return (
    <text class="knight-no" x={x + 0.5} y={y + 0.5}>
      {step + 1}
    </text>
  );
}

/** The mark of a square the knight can jump to. */
export function Dot({ b, i }: { b: Board; i: number }) {
  const { x, y } = spot(b, i);
  return <circle class="knight-dot" cx={x + 0.5} cy={y + 0.5} r={0.15} />;
}

/** The knight, in the cell it stands on (0..1). */
export function Knight() {
  return (
    <g class="knight-piece" transform="translate(.09 .09) scale(.0082)">
      <path class="knight-piece__rim" d={HEAD + FOOT} />
      <path d={HEAD + FOOT} />
      <path class="knight-piece__mane" d={MANE} />
      <circle class="knight-piece__eye" {...EYE} />
    </g>
  );
}
