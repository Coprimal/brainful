import type { Ends } from "./logic.ts";
import "./lines.css";

/** The mirror lines of a shape, in board cells: each draws itself. */
export const Lines = ({ lines }: { lines: readonly Ends[] }) => (
  <g class="mirror-lines">
    {lines.map(([x1, y1, x2, y2]) => {
      const d = `M${x1} ${y1}L${x2} ${y2}`;
      return (
        <g key={d}>
          <path class="mirror-line__halo" pathLength={1} d={d} />
          <path class="mirror-line" pathLength={1} d={d} />
        </g>
      );
    })}
  </g>
);
