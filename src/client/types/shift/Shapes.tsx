import { Outline, viewOf } from "../../board/Outline";
import { cellsOf, isRow, lineOf, type State } from "./logic.ts";
import "./shapes.css";

// The shift board's drawings, in cell units, shared by the view and the
// guide: a tile of each color with its own mark, a line that runs round the
// edge, the arrows, and a small picture.

const MARKS: Record<string, string> = {
  a: "M0.5 0.35a0.15 0.15 0 1 0 0 0.3a0.15 0.15 0 1 0 0 -0.3z",
  b: "M0.5 0.31L0.69 0.5L0.5 0.69L0.31 0.5z",
  c: "M0.5 0.34L0.67 0.64H0.33z",
};

/** A tile in its cell (0..1). */
export const Tile = ({ color }: { color: string }) => (
  <g class={`shift-tile is-${color}`}>
    <rect x={0.05} y={0.05} width={0.9} height={0.9} rx={0.17} />
    <path class="shift-tile__mark" d={MARKS[color]} />
  </g>
);

export const Tiles = ({
  n,
  s,
  but,
}: {
  n: number;
  s: State;
  /** A line that is drawn apart. */
  but?: string;
}) => {
  const out = but ? lineOf(n, but) : [];
  return (
    <>
      {[...s].map((color, i) =>
        out.includes(i) ? null : (
          <g key={i} transform={`translate(${i % n} ${Math.floor(i / n)})`}>
            <Tile color={color} />
          </g>
        ),
      )}
    </>
  );
};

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

/** A still board, for the goal. */
export const Picture = ({ n, s }: { n: number; s: State }) => (
  <svg
    class="shift-picture"
    viewBox={viewOf({ w: n, h: n })}
    aria-hidden="true"
  >
    <Outline b={cellsOf(n)} />
    <Tiles n={n} s={s} />
  </svg>
);
