import { useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import { WallBlocks } from "../../board/WallBlocks";
import { prefersStill } from "../../help/script";
import { TraceDemo } from "../../help/TraceDemo";
import type { GuideProps } from "../registry";
import {
  AFTER,
  BEFORE,
  BOARD,
  PATH,
  RULES,
  type RuleId,
  STATES,
  TEXT,
} from "./guide-data";
import { At, Chip, Die, Mark } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "roll" guide: a made-up board drawn with the game's own pieces. The
// hand leads the die as a drag does, and the core rule turns it
// (guide-data.ts). Under it the rules, each with a tiny picture. Reduced
// motion shows the solved still.

export default function RollGuide({ locale }: GuideProps) {
  // Starts solved under reduced motion, so the still never moves.
  const [n, setN] = useState(() => (prefersStill() ? PATH.length : 1));
  const state = STATES[Math.min(Math.max(n, 1), STATES.length) - 1];
  const mark = BOARD.marks[0];
  if (!state || !mark) return null;
  const met = state.met[0] ?? false;
  return (
    <>
      <TraceDemo
        locale={locale}
        text={TEXT}
        cells={PATH}
        slow={2.5}
        onReach={setN}
      >
        {(layer) => (
          <div class="rollg">
            <Grid w={BOARD.w} h={BOARD.h} cellMax={80}>
              <At i={mark.at} w={BOARD.w}>
                <Mark n={mark.n} met={met} />
              </At>
              <At i={state.at} w={BOARD.w}>
                <Die die={state.die} />
                {state.at === mark.at && <Chip n={mark.n} met={met} />}
              </At>
              {layer}
            </Grid>
          </div>
        )}
      </TraceDemo>
      <ul class="guide-rules">
        {RULES.map(({ id, text }) => (
          <li key={id}>
            <span class="rollg-strip" aria-hidden="true">
              <Strip id={id} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Two cells side by side that show one rule. */
function Strip({ id }: { id: RuleId }) {
  const { east, north } = BEFORE;
  return (
    <Grid w={2} h={1}>
      {id === "roll" && <Die die={BEFORE} hot={[AFTER.top]} />}
      {id === "match" && <Wanted die={BEFORE} met={false} />}
      {id === "seven" && <Die die={BEFORE} hot={[east, 7 - east]} />}
      {id === "dark" && <Die die={BEFORE} />}
      <At i={1} w={2}>
        {id === "roll" && <Die die={AFTER} hot={[AFTER.top]} />}
        {id === "match" && <Wanted die={AFTER} met />}
        {id === "seven" && <Die die={BEFORE} hot={[north, 7 - north]} />}
        {id === "dark" && <WallBlocks board={{ w: 1, h: 1, walls: [true] }} />}
      </At>
      {id === "roll" && (
        <g class="rollg-arrow" transform="translate(0 0.36)">
          <circle cx={1} cy={0.5} r={0.13} />
          <path d="M0.94 0.5H1.06M1.02 0.45L1.07 0.5L1.02 0.55" />
        </g>
      )}
    </Grid>
  );
}

/** A die on a mark that asks for the number AFTER has on top. */
function Wanted({ die, met }: { die: typeof BEFORE; met: boolean }) {
  return (
    <>
      <Die die={die} />
      <Chip n={AFTER.top} met={met} />
    </>
  );
}
