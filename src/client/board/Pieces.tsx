import { type Cell, cellsOf } from "../../core/pieces.ts";
import { edgePath, sizeOf } from "./pieces.ts";
import "./board.css";
import "./pieces.css";

// The drawings of a board that pieces are laid on (pieces.ts), for the views
// and the guides, in cell units.

/** The lines between cells of the group. */
const innerLines = (cells: readonly Cell[]): string => {
  const has = new Set(cells.map(String));
  return cells
    .flatMap(([x, y]) => [
      has.has(`${x + 1},${y}`) ? `M${x + 1} ${y}v1` : "",
      has.has(`${x},${y + 1}`) ? `M${x} ${y + 1}h1` : "",
    ])
    .join("");
};

/** The cells to lay the pieces on. */
export function Outline({ rows }: { rows: readonly string[] }) {
  const cells = cellsOf(rows);
  return (
    <g class="piece-board">
      <path class="piece-board__edge" d={edgePath(cells, 0, 0.12)} />
      <path class="piece-board__lines" d={innerLines(cells)} />
    </g>
  );
}

/** Piece `k` around (0, 0), its middle, so that it turns on the spot. */
export function Piece({ rows, k }: { rows: readonly string[]; k: number }) {
  const [w, h] = sizeOf(rows);
  const cells = cellsOf(rows);
  return (
    <g
      class="piece"
      style={{ "--piece-tint": `var(--board-region-${(k % 9) + 1})` }}
      transform={`translate(${-w / 2} ${-h / 2})`}
    >
      <path class="piece__edge" d={edgePath(cells, 0.045, 0.13)} />
      <path class="piece__lines" d={innerLines(cells)} />
    </g>
  );
}

/** A round arrow: this piece can be turned. */
export const TurnSign = () => (
  <g class="piece-turn">
    <circle r={0.2} />
    <path d="M0.09 -0.05A0.1 0.1 0 1 0 0.09 0.05M0.1 -0.12V-0.04H0.02" />
  </g>
);
