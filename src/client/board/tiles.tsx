import type { State } from "../../core/picture.ts";
import { spot } from "./moves.ts";
import { Outline, viewOf } from "./Outline";
import { cellsOf } from "./turns.ts";
import "./tiles.css";

// The colored tiles of a board to make look like a picture, in cell units,
// shared by its views and guides. Each color has its own mark.

const MARKS: Record<string, string> = {
  a: "M0.5 0.35a0.15 0.15 0 1 0 0 0.3a0.15 0.15 0 1 0 0 -0.3z",
  b: "M0.5 0.31L0.69 0.5L0.5 0.69L0.31 0.5z",
  c: "M0.5 0.34L0.67 0.64H0.33z",
};
/** In place of the triangle where tiles turn: it looks the same after a
 * quarter turn, as the other two do. */
const CROSS =
  "M0.44 0.33H0.56V0.44H0.67V0.56H0.56V0.67H0.44V0.56H0.33V0.44H0.44z";

/** A tile in its cell (0..1); `even`: on a board whose tiles turn. */
export const Tile = ({ color, even }: { color: string; even?: boolean }) => (
  <g class={`tile is-${color}`}>
    <rect x={0.05} y={0.05} width={0.9} height={0.9} rx={0.17} />
    <path class="tile__mark" d={even && color === "c" ? CROSS : MARKS[color]} />
  </g>
);

export const Tiles = ({
  n,
  s,
  but = [],
  even,
}: {
  n: number;
  s: State;
  /** Cells that are drawn apart. */
  but?: readonly number[];
  even?: boolean;
}) => (
  <>
    {[...s].map((color, i) => {
      if (but.includes(i)) return null;
      const { x, y } = spot({ w: n }, i);
      return (
        <g key={i} transform={`translate(${x} ${y})`}>
          <Tile color={color} even={even} />
        </g>
      );
    })}
  </>
);

/** A still board, for the goal. */
export const Picture = (props: { n: number; s: State; even?: boolean }) => (
  <svg
    class="tile-picture"
    viewBox={viewOf({ w: props.n, h: props.n })}
    aria-hidden="true"
  >
    <Outline b={cellsOf(props.n)} />
    <Tiles {...props} />
  </svg>
);
