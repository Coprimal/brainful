import { Tile } from "../../board/tiles";
import { isRow, lineOf, type State } from "./logic.ts";
import "./shapes.css";

// The shift board's own drawings, in cell units, shared by the view and the
// guide: a line that runs round the edge, and the arrows.

/** A line's tiles, repeated past both ends: what goes out on one side is seen
 * to come back on the other. To be moved, inside a clip of the board. */
export function Line({ n, s, line }: { n: number; s: State; line: string }) {
  const cells = lineOf(n, line);
  const at = Number(line[1]);
  return (
    <>
      {Array.from({ length: 3 * n }, (_, k) => {
        const [x, y] = isRow(line) ? [k - n, at] : [at, k - n];
        return (
          <g key={k} transform={`translate(${x} ${y})`}>
            <Tile color={s[cells[k % n] ?? 0] ?? ""} />
          </g>
        );
      })}
    </>
  );
}

/** An arrow head around (0, 0): `dx`, `dy` is the way it points. */
export const Arrow = ({ dx, dy }: { dx: number; dy: number }) => (
  <path
    class="shift-arrow"
    d="M-0.07 -0.13L0.07 0L-0.07 0.13"
    transform={`rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
  />
);
