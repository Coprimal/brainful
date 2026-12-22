import type { ComponentChildren } from "preact";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { RULES, START, STATES, TAP_CELLS, TAPS, TEXT, W } from "./guide-data";
import { At, Tile, Tray } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "slide" guide: a small made-up board drawn with the game's own pieces.
// Each tap slides the tiles that the game would (guide-data.ts). Under it, how
// to slide more than one, and what the tint means.

const H = START.length / W;

/** Tile `n` on its first cell, moved on by each tap that slides it. */
function Moving({ n, tap }: { n: number; tap: number }): ComponentChildren {
  const from = STATES[tap]?.indexOf(n) ?? 0;
  const to = STATES[tap + 1]?.indexOf(n);
  if (to === undefined) {
    // On its own cell from the tap that brought it there, or from the start.
    const first = STATES.findIndex((b) => b.indexOf(n) === n - 1);
    return (
      <Tile
        n={n}
        home={first === 0}
        after={first > 0 ? first - 1 : undefined}
      />
    );
  }
  const rest = <Moving n={n} tap={tap + 1} />;
  if (to === from) return rest;
  const dx = (to % W) - (from % W);
  const dy = Math.floor(to / W) - Math.floor(from / W);
  return (
    <g
      class="slideg-move"
      data-after={tap}
      style={{ "--dx": `${dx}px`, "--dy": `${dy}px` }}
    >
      {rest}
    </g>
  );
}

export default function SlideGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <div class="slideg" data-check-at>
          <Grid w={W} h={H}>
            <Tray w={W} h={H} />
            {START.map((n, i) =>
              n === 0 ? null : (
                <At key={n} i={i} w={W}>
                  <Moving n={n} tap={0} />
                </At>
              ),
            )}
            {/* Where the hand goes: the cells, which stay put */}
            {TAP_CELLS.map((c, k) => (
              <rect
                key={c}
                data-tap={TAPS[k]}
                x={c % W}
                y={Math.floor(c / W)}
                width={1}
                height={1}
                fill="none"
              />
            ))}
          </Grid>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ row, home, tap, text }) => (
          <li key={text.en}>
            <span class="slideg-strip" aria-hidden="true">
              <Grid w={row.length} h={1}>
                <Tray w={row.length} h={1} />
                {row.map((n, i) =>
                  n === 0 ? null : (
                    <At key={n} i={i} w={row.length}>
                      <Tile n={n} home={home.includes(n)} />
                    </At>
                  ),
                )}
                {tap !== undefined && (
                  <path
                    class="slideg-arrow"
                    d="M0.78 0.5H0.26M0.44 0.32L0.26 0.5L0.44 0.68"
                  />
                )}
              </Grid>
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
