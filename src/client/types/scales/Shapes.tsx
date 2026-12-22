import type { ComponentChildren } from "preact";
import { BEAM_Y, HALF, SCALE_H, W } from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The scales board's drawings, for the view and the guide, in board units.

/** A weight around (0, 0), in a box of side 1: a body with a knob. */
export const Weight = ({ n, fixed }: { n: number; fixed?: boolean }) => (
  <g class={fixed ? "scales-weight is-fixed" : "scales-weight"}>
    <path d="M-0.13 -0.27V-0.36A0.09 0.09 0 0 1 -0.04 -0.45H0.04A0.09 0.09 0 0 1 0.13 -0.36V-0.27H0.27A0.1 0.1 0 0 1 0.37 -0.19L0.46 0.34A0.1 0.1 0 0 1 0.36 0.46H-0.36A0.1 0.1 0 0 1 -0.46 0.34L-0.37 -0.19A0.1 0.1 0 0 1 -0.27 -0.27Z" />
    <text y={0.25}>{n}</text>
  </g>
);

/** The foot of a scale, from its top left corner. */
export const Stand = () => (
  <path
    class="scales-stand"
    d={`M${W / 2} ${BEAM_Y - 0.05}L${W / 2 + 0.42} ${SCALE_H - 0.13}H${W / 2 - 0.42}Z`}
  />
);

/** The beam around its own middle; the group around it leans it. */
export const Beam = ({ children }: { children?: ComponentChildren }) => (
  <>
    <path class="scales-beam" d="M-1.95 0H1.95" />
    {children}
    <circle class="scales-pivot" r={0.11} />
  </>
);

/** A pan, from the middle of its top, with its post down to the beam. */
export const Pan = ({ total }: { total?: number }) => (
  <>
    <path class="scales-post" d="M0 0.05V0.34" />
    <rect
      class="scales-pan"
      x={-HALF}
      y={0}
      width={2 * HALF}
      height={0.14}
      rx={0.07}
    />
    {total !== undefined && (
      <text class="scales-total" y={0.84}>
        {total}
      </text>
    )}
  </>
);
