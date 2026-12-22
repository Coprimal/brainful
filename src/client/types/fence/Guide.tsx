import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BOARD,
  doneAfter,
  RULES,
  STATES,
  TAP_SIDES,
  TAPS,
  TEXT,
} from "./guide-data";
import { LINE, lookOf } from "./logic.ts";
import { Clue, Cross, Dots, Line } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "fence" guide: a small made-up board drawn with the game's own pieces.
// Each tap draws a side until the loop closes, and a number steps back once it
// has its lines (guide-data.ts). Under it, the rules.

const PAD = 0.2;

function renderCell(x: number, y: number) {
  const i = y * BOARD.w + x;
  const n = BOARD.clues[i] ?? -1;
  if (n < 0) return null;
  const done = doneAfter(i);
  return (
    <g class="fenceg-clue" data-after={done > 0 ? String(done - 1) : undefined}>
      <Clue n={n} />
    </g>
  );
}

const drawn = STATES[0]?.flatMap((m, e) => (m === LINE ? e : [])) ?? [];

export default function FenceGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <div class="fenceg" data-check-at>
          <Grid
            w={BOARD.w}
            h={BOARD.h}
            pad={PAD}
            class="fence-grid"
            renderCell={renderCell}
            over={
              <>
                {drawn.map((e) => (
                  <Line key={e} board={BOARD} side={e} />
                ))}
                {TAP_SIDES.map((e, k) => (
                  <g key={e} data-tap={`s${e}`}>
                    <g class="fenceg-line" data-after={String(k)}>
                      <Line board={BOARD} side={e} />
                    </g>
                  </g>
                ))}
                <Dots board={BOARD} />
              </>
            }
          />
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ board, lines, crosses, text }) => (
          <li key={text.en}>
            <span class="fenceg-strip" aria-hidden="true">
              <Grid
                w={board.w}
                h={board.h}
                pad={PAD}
                class="fence-grid"
                renderCell={(x) => {
                  const n = board.clues[x] ?? -1;
                  return n < 0 ? null : <Clue n={n} />;
                }}
                over={
                  <>
                    {lines.map((e) => (
                      <Line key={e} board={board} side={e} />
                    ))}
                    {crosses.map((e) => (
                      <Cross key={e} board={board} side={e} />
                    ))}
                    <Dots
                      board={board}
                      wrong={
                        lookOf(
                          board,
                          board.ends.map((_, e) =>
                            lines.includes(e) ? LINE : 0,
                          ),
                        ).branches
                      }
                    />
                  </>
                }
              />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
