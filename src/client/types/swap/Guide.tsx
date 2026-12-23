import type { ComponentChildren } from "preact";
import { spot } from "../../board/moves.ts";
import { Outline, viewOf } from "../../board/Outline";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  DEMO,
  PAUSE,
  RULES,
  type Strip,
  TAPS,
  TEXT,
  TICKS,
  WAY,
} from "./guide-data";
import { boardOf, cellsOf, kindAt, type State } from "./logic.ts";
import { Cell, Picture, Piece, Tick } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "swap" guide: one row of cells and its goal, drawn with the game's own
// pieces. The hand steps and jumps until both look the same; then a strip per
// rule.

const B = boardOf(DEMO);

/** The piece that starts in cell `i`, inside its moves. */
function Mover({ i }: { i: number }) {
  let piece: ComponentChildren = <Piece kind={kindAt(B.start, i) ?? "a"} />;
  let at = i;
  const moves = WAY.flatMap((m, k) => {
    if (m.from !== at) return [];
    at = m.to;
    return { k, dx: spot(B, m.to).x - spot(B, m.from).x };
  });
  for (const { k, dx } of moves)
    piece = (
      <g class="swapg-move" data-after={k} style={{ "--dx": `${dx}px` }}>
        {piece}
      </g>
    );
  return <g transform={`translate(${spot(B, i).x} 0)`}>{piece}</g>;
}

/** Each jump: which piece makes it, by the cell it started on. */
const JUMPS = WAY.flatMap((m, k) => {
  if (Math.abs(m.to - m.from) < 2) return [];
  const id = cellsOf(B.start).find(
    (i) =>
      WAY.slice(0, k).reduce((c, w) => (c === w.from ? w.to : c), i) === m.from,
  );
  return id === undefined ? [] : { k, id };
});

const rowOf = (s: State) => ({
  w: s.length,
  h: 1,
  open: [...s].map(() => true),
});

function Row({ s, goal }: { s: State; goal?: State }) {
  return (
    <span style={{ width: `${s.length * (goal ? 30 : 15)}px` }}>
      <Picture b={rowOf(s)} s={s} goal={goal} />
    </span>
  );
}

function Rule({ strip: { from, to, goal } }: { strip: Strip }) {
  return (
    <>
      <Row s={from} goal={goal} />
      {to && (
        <svg class="swapg-arrow" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M1.500 5H8.500M5.700 2.200L8.500 5L5.700 7.800" />
        </svg>
      )}
      {to && <Row s={to} />}
    </>
  );
}

export default function SwapGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={PAUSE}>
        <div class="swapg-demo">
          <div class="swapg-goal">
            <span>{locale === "vi" ? "Đích" : "Goal"}</span>
            <Picture b={B} s={B.goal} />
          </div>
          <div class="swapg-board" data-check-at>
            <svg class="swap-picture" viewBox={viewOf(B)} aria-hidden="true">
              <Outline b={B} draw={() => <Cell />} />
              {cellsOf(B.start).map((i) => (
                <Mover key={i} i={i} />
              ))}
              {TICKS.map(({ at, k }) => (
                <g key={at} transform={`translate(${at} 0)`}>
                  <g class="swapg-tick" data-after={k}>
                    <Tick />
                  </g>
                </g>
              ))}
              {/* A piece that jumps goes over the others */}
              {JUMPS.map(({ k, id }) => (
                <g key={k} class="swapg-top" data-during={k}>
                  <Mover i={id} />
                </g>
              ))}
              {/* Where the hand goes: the cells, which stay put */}
              {WAY.map((m, k) => (
                <rect
                  key={TAPS[k]}
                  data-tap={TAPS[k]}
                  x={m.from}
                  y={0}
                  width={1}
                  height={1}
                  fill="none"
                />
              ))}
            </svg>
          </div>
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <span class="swapg-strip" aria-hidden="true">
              <Rule strip={strip} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
