import type { SVGAttributes } from "preact";
import "./tile.css";

/** A square to light up, in its cell (0..1); shared with the guide. */
export const Tile = ({
  class: cls = "",
  ...light
}: SVGAttributes<SVGRectElement>) => (
  <>
    <rect class="recall-lip" x={0.1} y={0.13} width={0.8} height={0.8} />
    <g class="recall-top">
      <rect class="recall-face" x={0.1} y={0.1} width={0.8} height={0.8} />
      <rect
        {...light}
        class={`recall-light ${cls}`}
        x={0.1}
        y={0.1}
        width={0.8}
        height={0.8}
      />
    </g>
  </>
);

/** The mark of a wrong tap, in its cell. */
export const Cross = () => (
  <path class="recall-cross" d="M0.36 0.34L0.64 0.62M0.64 0.34L0.36 0.62" />
);
