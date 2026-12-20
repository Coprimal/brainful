import { Grid } from "../../board/Grid";
import { PathLayer } from "../../board/PathLayer";
import { Demo } from "../../help/Demo";
import type { GuideProps } from "../registry";
import { LEVEL, pathAt, SCRIPT } from "./guide-data";

// The "trail" guide: a made-up 3x3 board drawn with the game's own Grid and
// PathLayer. The hand drags through the walk built and checked by the core
// rule (guide-data.ts), one beat per cell.

const clueAt = (x: number, y: number) =>
  LEVEL.clues.find((c) => c.x === x && c.y === y)?.n;

function renderCell(x: number, y: number) {
  const n = clueAt(x, y);
  if (n === undefined) return null;
  return (
    <g>
      <circle
        cx={0.5}
        cy={0.5}
        r={0.34}
        style={{
          fill: "var(--board-clue-bg)",
          stroke: "var(--board-clue-ink)",
        }}
        stroke-width={0.04}
      />
      <text
        x={0.5}
        y={0.5}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={0.36}
        font-weight={700}
        style={{ fill: "var(--board-clue-ink)" }}
      >
        {n}
      </text>
    </g>
  );
}

export default function TrailGuide({ locale }: GuideProps) {
  return (
    <Demo locale={locale} script={SCRIPT}>
      {(beat, { still }) => (
        <Grid
          w={LEVEL.w}
          h={LEVEL.h}
          renderCell={renderCell}
          cellProps={(x, y) => ({ "data-cell": `${x},${y}` })}
        >
          <PathLayer cells={pathAt(beat)} animate={!still} />
        </Grid>
      )}
    </Demo>
  );
}
