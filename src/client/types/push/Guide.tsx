import { useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import type { Dir } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { prefersStill } from "../../help/script";
import { TraceDemo } from "../../help/TraceDemo";
import type { GuideProps } from "../registry";
import { BOARD, LIMITS, MOVES, PATH, STATES, TEXT } from "./guide-data";
import { At, Crate, Player, Spot } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "push" guide: a made-up board drawn with the game's own pieces. The
// hand leads the player as a drag does, and the crate goes where the core
// rule puts it (guide-data.ts). Under it, the two pushes that do nothing,
// each a row of three cells crossed out. Reduced motion shows the solved
// still.

export default function PushGuide({ locale }: GuideProps) {
  // Starts solved under reduced motion, so the still never moves.
  const [n, setN] = useState(() => (prefersStill() ? PATH.length : 1));
  const k = Math.min(Math.max(n, 1), STATES.length) - 1;
  const state = STATES[k] ?? { at: 0, crates: [] };
  const facing = (MOVES[Math.max(0, k - 1)] ?? "R") as Dir;
  return (
    <>
      <TraceDemo locale={locale} text={TEXT} cells={PATH} onReach={setN}>
        {(layer) => (
          <div class="pushg">
            <Grid w={BOARD.w} h={BOARD.h}>
              <WallBlocks board={BOARD} />
              {BOARD.spots.map((spot, i) =>
                spot ? (
                  <At key={i} i={i} w={BOARD.w}>
                    <Spot />
                  </At>
                ) : null,
              )}
              {state.crates.map((c, j) => (
                <At key={j} i={c} w={BOARD.w}>
                  <Crate on={BOARD.spots[c] ?? false} />
                </At>
              ))}
              <At i={state.at} w={BOARD.w}>
                <Player dir={facing} />
              </At>
              {layer}
            </Grid>
          </div>
        )}
      </TraceDemo>
      <ul class="pushg-limits">
        {LIMITS.map(({ row, text }) => (
          <li key={row} class="pushg-limit">
            <span class="pushg-limit__board" aria-hidden="true">
              <Strip row={row} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** A row of cells with a cross over the push that does nothing. */
function Strip({ row }: { row: string }) {
  const cells = [...row];
  const walls = cells.map((c) => c === "#");
  return (
    <Grid w={cells.length} h={1}>
      <WallBlocks board={{ w: cells.length, h: 1, walls }} />
      {cells.map((c, i) => (
        <At key={i} i={i} w={cells.length}>
          {c === "@" && <Player dir="R" />}
          {c === "B" && <Crate on={false} />}
        </At>
      ))}
      <g class="pushg-cross">
        <circle cx={2} cy={0.5} r={0.2} />
        <path d="M1.92 0.42L2.08 0.58M2.08 0.42L1.92 0.58" />
      </g>
    </Grid>
  );
}
