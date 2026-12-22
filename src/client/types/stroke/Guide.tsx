import type { ComponentChildren } from "preact";
import {
  type Dot,
  lineBetween,
  type StrokeData,
} from "../../../core/types/stroke-sim.ts";
import { TraceDemo } from "../../help/TraceDemo";
import type { GuideProps } from "../registry";
import { FIGURE, RULES, TEXT, WALK } from "./guide-data";
import { isStuck, type Walk } from "./logic.ts";
import { Frame, frameOf, Line, Spot } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "stroke" guide: a made-up house drawn in one stroke by the hand, then
// the rules, each with a small figure (guide-data.ts).

const CELLS = WALK.map((i) => {
  const { x, y } = FIGURE.dots[i] as Dot;
  return [x, y] as const;
});

/** A figure, with `children` over its lines and under its dots. */
function Figure({
  d,
  children,
}: {
  d: StrokeData;
  children: ComponentChildren;
}) {
  const { x, y, across, down } = frameOf(d);
  return (
    <svg
      class="strokeg-figure"
      viewBox={`${x} ${y} ${across} ${down}`}
      aria-hidden="true"
    >
      <Frame d={d} />
      {d.lines.map((l, i) => (
        <Line key={l.join()} d={d} line={i} />
      ))}
      {children}
      {d.dots.map((p) => (
        <Spot key={`${p.x},${p.y}`} at={p} />
      ))}
    </svg>
  );
}

function Rule({ d, walk }: { d: StrokeData; walk: Walk }) {
  const end = d.dots[walk[walk.length - 1] ?? 0] as Dot;
  return (
    <Figure d={d}>
      {walk.slice(1).map((to, i) => (
        <Line
          key={`${walk[i]}-${to}`}
          d={d}
          line={lineBetween(d, walk[i] ?? 0, to)}
          class="strokeg-drawn"
        />
      ))}
      {isStuck(d, walk) && (
        <circle class="strokeg-stuck" cx={end.x} cy={end.y} r={0.42} />
      )}
    </Figure>
  );
}

export default function StrokeGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="strokeg">
        <TraceDemo locale={locale} text={TEXT} cells={CELLS} tints={false}>
          {(layer) => (
            <Figure d={FIGURE}>
              {/* The demo walks through cell centres; the dots are on corners */}
              <g transform="translate(-0.5 -0.5)">{layer}</g>
            </Figure>
          )}
        </TraceDemo>
      </div>
      <ul class="guide-rules">
        {RULES.map(({ figure, walk, text }) => (
          <li key={text.en}>
            <span class="strokeg-strip" aria-hidden="true">
              <Rule d={figure} walk={walk} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
