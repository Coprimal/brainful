import { SIDES } from "../../../core/types/pipes-sim.ts";
import "./shapes.css";

// The pipes board's pieces, for the view and the guide, in cell units (0..1).
// A pipe is its open sides from the centre to the edges; a tile with one open
// side ends in a round cap. Water is a second copy over the dry one, so it
// comes and goes with opacity alone.

// A hair past the edge, so that no seam shows where two pipes meet.
const ENDS = ["V-0.01", "H1.01", "V1.01", "H-0.01"];

const arms = (tile: number) =>
  SIDES.filter((k) => tile & (1 << k))
    .map((k) => `M0.5 0.5${ENDS[k]}`)
    .join("");

const isCap = (tile: number) => (tile & (tile - 1)) === 0;

const EDGES = ["0.5 0", "1 0.5", "0.5 1", "0 0.5"];

/**
 * The ways water runs through a tile: in at side `inlet` (-1: it starts at
 * the centre), then out at each other open side. One path, whose dashes begin
 * anew on each way, so they stay in step.
 */
function stream(tile: number, inlet: number): string {
  const into = inlet < 0 ? "M0.5 0.5" : `M${EDGES[inlet]}L0.5 0.5`;
  const outs = SIDES.filter((k) => k !== inlet && tile & (1 << k));
  return outs.map((k) => `${into}L${EDGES[k]}`).join("") || into;
}

function Layer({ tile }: { tile: number }) {
  return (
    <>
      <path d={arms(tile)} />
      {/* The round end, or the round elbow where the arms meet */}
      <circle cx={0.5} cy={0.5} r={isCap(tile) ? 0.2 : 0.1} />
    </>
  );
}

/** A tile's pipe, with water when `wet`, or (the guide) once tap `after` of
 * the demo has landed. The water comes in at side `inlet`, -1 at the source. */
export function Pipe({
  tile,
  wet,
  inlet,
  after,
}: {
  tile: number;
  wet: boolean;
  inlet: number;
  after?: number;
}) {
  return (
    <>
      {/* The whole cell: a group around it turns about the cell's centre */}
      <rect width={1} height={1} fill="none" />
      <g class="pipe">
        <Layer tile={tile} />
      </g>
      <g
        class={wet ? "pipe pipe--water is-on" : "pipe pipe--water"}
        data-after={after}
      >
        <Layer tile={tile} />
        {/* Always there, so that every tile's stream runs in step */}
        <path class="pipe-stream" d={stream(tile, inlet)} />
      </g>
    </>
  );
}

/** Where the water comes from: a drop on a round plate, always upright. */
export const Source = () => (
  <g class="pipe-source">
    <circle cx={0.5} cy={0.5} r={0.27} />
    <path d="M0.5 0.33C0.56 0.43 0.61 0.49 0.61 0.56A0.11 0.11 0 0 1 0.39 0.56C0.39 0.49 0.44 0.43 0.5 0.33Z" />
  </g>
);

const LEAK_AT = [
  [0.5, 0.13],
  [0.87, 0.5],
  [0.5, 0.87],
  [0.13, 0.5],
] as const;

/** Water runs out of side `k`: a red dot on the open end. */
export const Leak = ({ k }: { k: number }) => {
  const [cx, cy] = LEAK_AT[k] ?? [0.5, 0.5];
  return <circle class="pipe-leak" cx={cx} cy={cy} r={0.12} />;
};
