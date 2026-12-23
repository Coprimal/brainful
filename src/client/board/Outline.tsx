import type { ComponentChildren } from "preact";
import { type Cells, spot } from "./moves.ts";
import "./board.css";
import "./moves.css";

// The ground of a board of any outline, in cell units: one shape with a round
// rim and a thin pale edge, and the mark of a cell a piece can go to. Shared
// by MoveBoard, its types' small pictures and their guides.

/** Room around the cells, in cell units: the board's own rim. */
export const PAD = 0.2;

/** The viewBox of a board. */
export const viewOf = (b: Pick<Cells, "w" | "h">) =>
  `${-PAD} ${-PAD} ${b.w + 2 * PAD} ${b.h + 2 * PAD}`;

/** The board; `draw`: what each cell has on it, at its place (0..1). */
export function Outline({
  b,
  draw,
}: {
  b: Cells;
  draw?: (i: number) => ComponentChildren;
}) {
  const cells = b.open.flatMap((open, i) => (open ? { i, ...spot(b, i) } : []));
  const d = cells.map(({ x, y }) => `M${x} ${y}h1v1h-1z`).join("");
  return (
    <g class="mv-ground">
      <path class="mv-edge" d={d} />
      <path class="mv-top" d={d} />
      {draw &&
        cells.map(({ i, x, y }) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            {draw(i)}
          </g>
        ))}
    </g>
  );
}

/** The mark of cell `i`: a piece can go there. */
export function Ring({ b, i }: { b: Cells; i: number }) {
  const { x, y } = spot(b, i);
  return <circle class="mv-ring" cx={x + 0.5} cy={y + 0.5} r={0.3} />;
}
