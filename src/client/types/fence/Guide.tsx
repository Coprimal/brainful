import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BOARD,
  doneAfter,
  LOOKS,
  RESTS,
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
// Each tap draws a side until the loop closes; one makes a branch, and the next
// tap turns it into a cross. A number steps back once it has its lines
// (guide-data.ts). Under it, the rules.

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

/** What tap `k` puts on its side; a line that the next tap turns into a cross
 * goes again, with its branch. */
function Tapped({ k }: { k: number }) {
  const e = TAP_SIDES[k] ?? 0;
  if (STATES[k + 1]?.[e] !== LINE)
    return (
      <g class="fenceg-line" data-after={String(k)}>
        <Cross board={BOARD} side={e} />
      </g>
    );
  const passing = TAP_SIDES[k + 1] === e;
  return (
    <g
      class="fenceg-line"
      data-after={passing ? undefined : String(k)}
      data-during={passing ? String(k) : undefined}
    >
      <Line board={BOARD} side={e} />
    </g>
  );
}

function Strip({ rule }: { rule: (typeof RULES)[number] }) {
  const { board, steps, lines, crosses } = rule;
  const marks = board.ends.map((_, e) => (lines.includes(e) ? LINE : 0));
  const pieces = (
    <>
      {lines.map((e) => (
        <Line key={e} board={board} side={e} />
      ))}
      {crosses.map((e) => (
        <Cross key={e} board={board} side={e} />
      ))}
      <Dots board={board} wrong={lookOf(board, marks).branches} />
    </>
  );
  if (steps)
    return (
      <svg
        viewBox={`${-PAD} ${-PAD} ${board.w + 2 * PAD} ${board.h + 2 * PAD}`}
        aria-hidden="true"
      >
        {pieces}
        <path
          class="fenceg-arrow"
          d="M0.32 0.5h0.32m-0.12-0.12l0.12 0.12l-0.12 0.12M1.36 0.5h0.32m-0.12-0.12l0.12 0.12l-0.12 0.12"
        />
      </svg>
    );
  return (
    <Grid
      w={board.w}
      h={board.h}
      pad={PAD}
      class="fence-grid"
      renderCell={(x) => {
        const n = board.clues[x] ?? -1;
        return n < 0 ? null : <Clue n={n} />;
      }}
      over={pieces}
    />
  );
}

export default function FenceGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={RESTS}>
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
                  <g key={`${e}-${STATES[k + 1]?.[e]}`} data-tap={`s${e}`}>
                    <Tapped k={k} />
                  </g>
                ))}
                <Dots board={BOARD} />
                {LOOKS.map(({ branches }, n) =>
                  branches.length > 0 ? (
                    <g key={branches.join()} data-during={String(n - 1)}>
                      <Dots board={BOARD} wrong={branches} />
                    </g>
                  ) : null,
                )}
              </>
            }
          />
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map((rule) => (
          <li key={rule.text.en}>
            <span class="fenceg-strip" aria-hidden="true">
              <Strip rule={rule} />
            </span>
            <span>{rule.text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
