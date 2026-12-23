import type { ComponentChildren } from "preact";
import { numbersOf } from "../../../core/types/fleet-sim.ts";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  CELLS,
  DEMO,
  PAUSE,
  RULES,
  TAPS,
  TEXT,
  WRONG_AT,
  WRONG_TAP,
} from "./guide-data";
import { Count, Hull, Patch, Sea, Ship, Wave } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "fleet" guide: a small made-up board drawn with the game's own Grid and
// drawings, on which the hand marks a wrong ship, turns it into water and then
// finds the ships. Under it, a strip per rule.

const W = 4;
const NUMBERS = numbersOf(DEMO);
/** The cell that is marked wrong first, then as water. */
const NOTE = CELLS[WRONG_TAP] ?? [0, 0];

function renderCell(x: number, y: number) {
  const n = NUMBERS[y * W + x] ?? -1;
  if (n >= 0)
    return (
      <>
        <Count n={n} />
        {x === WRONG_AT.x && y === WRONG_AT.y && (
          <g data-during={String(WRONG_TAP)}>
            <Count n={n} state="wrong" />
          </g>
        )}
      </>
    );
  const tap = TAPS.lastIndexOf(`c${x}${y}`);
  if (tap < 0) return null;
  const target = (
    <rect data-tap={TAPS[tap]} width={1} height={1} fill="transparent" />
  );
  if (NOTE[0] === x && NOTE[1] === y)
    return (
      <>
        {target}
        <g data-during={String(WRONG_TAP)}>
          <Hull />
        </g>
        <g class="flg-still" data-after={String(tap)}>
          <Wave />
        </g>
      </>
    );
  // The ship of two: its upper part grows down once the lower one is there.
  return (
    <>
      {target}
      <g class="flg-still" data-after={String(tap)}>
        <Hull />
      </g>
      {CELLS.some((c) => c[0] === x && c[1] === y + 1) && y > 1 && (
        <g class="flg-still" data-after={String(tap + 1)}>
          <Hull down />
        </g>
      )}
    </>
  );
}

/** Some cells moved to (x, y) of a strip. */
const At = (p: { x: number; y: number; children: ComponentChildren }) => (
  <g transform={`translate(${p.x} ${p.y})`}>{p.children}</g>
);

const AROUND = Array.from({ length: 9 }, (_, i) => i).filter((i) => i !== 4);

export default function FleetGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={PAUSE}>
        <div class="flg-board" data-check-at>
          <Grid w={W} h={W} renderCell={renderCell}>
            {NUMBERS.map((n, i) =>
              n < 0 ? null : <Sea key={i} x={i % W} y={Math.floor(i / W)} />,
            )}
            <Sea {...WRONG_AT} wrong data-during={String(WRONG_TAP)} />
            <Sea x={NOTE[0]} y={NOTE[1]} data-after={String(WRONG_TAP + 1)} />
          </Grid>
        </div>
      </TapDemo>
      <ul class="guide-rules flg-rules">
        <li>
          <span class="flg-strip" aria-hidden="true">
            <Patch w={3} h={3}>
              {AROUND.map((i) => (
                <rect
                  key={i}
                  class="flg-around"
                  x={(i % 3) + 0.05}
                  y={Math.floor(i / 3) + 0.05}
                  width={0.9}
                  height={0.9}
                  rx={0.1}
                />
              ))}
              <At x={0} y={0}>
                <Hull right />
              </At>
              <At x={1} y={0}>
                <Hull />
              </At>
              <At x={2} y={2}>
                <Hull />
              </At>
              <Sea x={1} y={1} />
              <At x={1} y={1}>
                <Count n={3} />
              </At>
            </Patch>
          </span>
          <span>{RULES.number[locale]}</span>
        </li>
        <li>
          <span class="flg-strip" aria-hidden="true">
            <Patch w={3} h={2}>
              <At x={0} y={0}>
                <Hull right class="is-wrong" />
              </At>
              <At x={1} y={0}>
                <Hull class="is-wrong" />
              </At>
              <At x={2} y={1}>
                <Hull class="is-wrong" />
              </At>
            </Patch>
          </span>
          <span>{RULES.apart[locale]}</span>
        </li>
        <li>
          <span class="flg-strip" aria-hidden="true">
            <svg viewBox="0 0.1 3 0.8" aria-hidden="true">
              <Ship length={3} />
            </svg>
          </span>
          <span>{RULES.list[locale]}</span>
        </li>
        <li>
          <span class="flg-strip flg-strip--one" aria-hidden="true">
            <Patch w={1} h={1}>
              <Sea x={0} y={0} />
              <Wave />
            </Patch>
          </span>
          <span>{RULES.water[locale]}</span>
        </li>
      </ul>
    </>
  );
}
