import type { ComponentChildren } from "preact";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  inlet,
  LEAKS,
  RULES,
  SOURCE,
  STATES,
  TAP_CELLS,
  TAPS,
  TEXT,
  wetAfter,
} from "./guide-data";
import { Leak, Pipe, Source } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "pipes" guide: a small made-up board drawn with the game's own pieces.
// Each tap turns a tile a quarter, and the water and the leaks follow as the
// core says (guide-data.ts). Under it, how to read a joint and a leak.

const BOARD = STATES[0] ?? { w: 0, h: 0, tiles: [] };
const SOLVED = STATES[STATES.length - 1] ?? BOARD;

/** A tile drawn solved, a quarter turned back for each tap still to come. */
function Turning({
  taps,
  children,
}: {
  taps: number[];
  children: ComponentChildren;
}) {
  const [k, ...rest] = taps;
  if (k === undefined) return <>{children}</>;
  return (
    <g class="pipesg-turn" data-after={String(k)}>
      <Turning taps={rest}>{children}</Turning>
    </g>
  );
}

function renderCell(x: number, y: number) {
  const i = y * BOARD.w + x;
  const taps = TAP_CELLS.flatMap(([a, b], k) => (a === x && b === y ? k : []));
  const wet = wetAfter(i);
  return (
    <>
      <g data-tap={`t${x}${y}`}>
        <Turning taps={taps}>
          <Pipe
            tile={SOLVED.tiles[i] ?? 1}
            wet={wet === 0}
            inlet={inlet(i)}
            after={wet > 0 ? wet - 1 : undefined}
          />
        </Turning>
        {x === SOURCE.x && y === SOURCE.y && <Source />}
      </g>
      {LEAKS.filter((l) => l.i === i).map(({ k, from, to }) => (
        <g key={`${k},${from}`} class="pipesg-gone" data-after={String(to - 1)}>
          <g data-after={from > 0 ? String(from - 1) : undefined}>
            <Leak k={k} />
          </g>
        </g>
      ))}
    </>
  );
}

export default function PipesGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <div class="pipesg" data-check-at>
          <Grid w={BOARD.w} h={BOARD.h} renderCell={renderCell} />
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ tiles, text }) => (
          <li key={text.en}>
            <span class="pipesg-strip" aria-hidden="true">
              <Grid
                w={2}
                h={1}
                renderCell={(x) => (
                  <>
                    <Pipe
                      tile={tiles[x] ?? 1}
                      wet={x === 0 || tiles[1] === 8}
                      inlet={x === 0 ? -1 : 3}
                    />
                    {x === 0 && tiles[1] !== 8 && <Leak k={1} />}
                  </>
                )}
              />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
