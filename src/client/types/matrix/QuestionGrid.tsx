import type { Picture as PictureData } from "../../../core/types/matrix-sim.ts";
import type { Axis } from "../../../core/types/matrix-solve.ts";
import { Grid } from "../../board/Grid";
import { Gap, Picture } from "./Shapes.tsx";
import "./question-grid.css";

/** The 3×3 grid of a question; `pick` stands in the gap. `axis`: the lines a
 * rule speaks of are outlined. */
export function QuestionGrid(props: {
  cells: readonly PictureData[];
  pick?: PictureData;
  axis?: Axis;
  /** The widest a cell gets, in px. */
  cellMax: number;
}) {
  const { cells, pick, axis } = props;
  return (
    <Grid
      w={3}
      h={3}
      cellMax={props.cellMax}
      class="matrix-grid"
      renderCell={(x, y) => {
        const p = cells[y * 3 + x];
        if (p) return <Picture p={p} />;
        if (!pick) return <Gap />;
        return (
          <>
            <rect
              class="matrix-grid__mine"
              x={0.06}
              y={0.06}
              width={0.88}
              height={0.88}
              rx={0.12}
            />
            <g key={JSON.stringify(pick)} class="matrix-grid__put">
              <Picture p={pick} />
            </g>
          </>
        );
      }}
      over={
        axis &&
        [0, 1, 2].map((i) => (
          <rect
            key={i}
            class="matrix-grid__line"
            x={(axis === "cols" ? i : 0) + 0.05}
            y={(axis === "rows" ? i : 0) + 0.05}
            width={(axis === "cols" ? 1 : 3) - 0.1}
            height={(axis === "rows" ? 1 : 3) - 0.1}
            rx={0.14}
          />
        ))
      }
    />
  );
}
