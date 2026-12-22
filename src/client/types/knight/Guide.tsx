import type { ComponentChildren } from "preact";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { DEMO, RULES, type Strip, TEXT } from "./guide-data";
import { type Board, boardOf, isStuck, spot, waysOn } from "./logic.ts";
import { Been, Count, Dot, Holes, Knight, Square, viewOf } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "knight" guide: a small board the hand plays to the end, then the rules,
// the first of them the knight's own move: not everyone plays chess.

const B = boardOf(DEMO.d);
const TAPS = DEMO.walk.slice(1).map(String);

function Svg({ b, children }: { b: Board; children: ComponentChildren }) {
  return (
    <svg class="knightg-board" viewBox={viewOf(b)} aria-hidden="true">
      <Holes b={b} />
      {children}
    </svg>
  );
}

const squares = (b: Board) => b.open.flatMap((open, i) => (open ? i : []));

/** The marked squares after `n` jumps. */
const Dots = ({ b, n }: { b: Board; n: number }) => (
  <>
    {waysOn(b, DEMO.walk.slice(0, n + 1)).map((i) => (
      <Dot key={i} b={b} i={i} />
    ))}
  </>
);

/** The knight inside its jumps from the `n`th on, one group in the other, so
 * that each jump moves it on from where the ones before brought it. */
function Hops({ n }: { n: number }) {
  const [from, to] = [DEMO.walk[n], DEMO.walk[n + 1]];
  if (from === undefined || to === undefined) return <Knight />;
  const [p, q] = [spot(B, from), spot(B, to)];
  return (
    <g
      class="knightg-hop"
      data-after={n}
      style={{ "--hop": `translate(${q.x - p.x}px, ${q.y - p.y}px)` }}
    >
      <Hops n={n + 1} />
    </g>
  );
}

function Demo() {
  const start = spot(B, B.start);
  return (
    <Svg b={B}>
      {squares(B).map((i) => (
        <g key={i} data-tap={i}>
          <Square b={B} i={i} />
        </g>
      ))}
      {DEMO.walk.map((i, step) => (
        <g key={i}>
          <g data-after={step > 0 ? step - 1 : undefined}>
            <Been b={B} i={i} step={step} />
          </g>
          {i !== DEMO.walk.at(-1) && (
            <g data-after={step}>
              <Count b={B} i={i} step={step} />
            </g>
          )}
          {step > 0 && (
            <g data-during={step - 1}>
              <Dots b={B} n={step} />
            </g>
          )}
        </g>
      ))}
      {/* The first dots show until the first tap */}
      <g data-after={0} />
      <g class="knightg-first">
        <Dots b={B} n={0} />
      </g>
      <g transform={`translate(${start.x} ${start.y})`}>
        <Hops n={0} />
      </g>
    </Svg>
  );
}

function Rule({ strip: { d, walk, path } }: { strip: Strip }) {
  const b = boardOf(d);
  const at = walk[walk.length - 1] ?? b.start;
  const { x, y } = spot(b, at);
  return (
    <Svg b={b}>
      <g data-stuck={isStuck(b, walk) ? "" : undefined}>
        {squares(b).map((i) => (
          <g key={i} class={walk.includes(i) ? "" : "is-left"}>
            <Square b={b} i={i} />
          </g>
        ))}
        {walk.map((i, step) => (
          <g key={i}>
            <Been b={b} i={i} step={step} />
            {i !== at && <Count b={b} i={i} step={step} />}
          </g>
        ))}
        {path && (
          <polyline
            class="knightg-path"
            points={path.map(([px, py]) => `${px + 0.5},${py + 0.5}`).join(" ")}
          />
        )}
        {waysOn(b, walk).map((i) => (
          <Dot key={i} b={b} i={i} />
        ))}
        <g transform={`translate(${x} ${y})`}>
          <Knight />
        </g>
      </g>
    </Svg>
  );
}

export default function KnightGuide({ locale }: GuideProps) {
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <div class="knightg-demo">
          <Demo />
        </div>
      </TapDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <span class="knightg-strip" aria-hidden="true">
              <Rule strip={strip} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
