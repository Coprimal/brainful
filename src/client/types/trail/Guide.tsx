import { Grid } from "../../board/Grid";
import { TraceDemo } from "../../help/TraceDemo";
import type { GuideProps } from "../registry";
import { LEVEL, PATH, TEXT } from "./guide-data";

export { KEYS as keys } from "./guide-data";

// The "trail" guide: a made-up 3x3 board drawn with the game's own Grid. The
// hand traces the walk built and checked by the core rule (guide-data.ts) in
// one smooth stroke.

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
        r={0.29}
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
        font-size={0.3}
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
    <TraceDemo locale={locale} text={TEXT} cells={PATH}>
      {(layer) => (
        <Grid w={LEVEL.w} h={LEVEL.h} renderCell={renderCell}>
          {layer}
        </Grid>
      )}
    </TraceDemo>
  );
}
