import type { Sign } from "../../../core/types/latin-sim.ts";
import "./shapes.css";

// A sign between two cells, shared by the view and the guide: a bold chevron
// on the grid line, on a small cell-colored plate the line passes under. Its
// open side faces the larger number.

/** The plate's half width along the line across it, and half height. */
const W = 0.13;
const H = 0.17;

/** How far a sign opening to the left (">") turns. */
const TURN = { "r>": 0, "r<": 180, "d>": 90, "d<": -90 } as const;

/** In board units, so draw it among the Grid's children. */
export function SignMark({ s, err }: { s: Sign; err?: boolean }) {
  const x = s.side === "r" ? s.x + 1 : s.x + 0.5;
  const y = s.side === "r" ? s.y + 0.5 : s.y + 1;
  return (
    <g
      class="latin-sign"
      transform={`translate(${x} ${y}) rotate(${TURN[`${s.side}${s.kind}`]})`}
      data-err={err ? "" : undefined}
    >
      <rect
        class="latin-sign__plate"
        x={-W}
        y={-H}
        width={2 * W}
        height={2 * H}
        rx={0.08}
      />
      <path class="latin-sign__line" d="M-0.06 -0.11L0.07 0L-0.06 0.11" />
    </g>
  );
}
