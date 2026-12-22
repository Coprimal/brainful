import type { ComponentChildren } from "preact";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { DEMO, RULES, STATES, STEPS, TAPS, TEXT } from "./guide-data";
import {
  arrowAt,
  boatAt,
  downOf,
  type Kind,
  type Play,
  type Point,
  placeOf,
  W,
} from "./logic.ts";
import { Arrow, Hull, Land, Seats, Who } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "river" guide: a small made-up crossing, drawn with the game's own
// pieces. Each tap gets someone in or rows the boat as the game would
// (guide-data.ts). Under it, the two rules.

const PAD = 0.08;

/** What lies at `of` at the start, moved on by every tap that changes it. */
function Moving({
  of,
  children,
}: {
  of: (play: Play) => Point;
  children: ComponentChildren;
}) {
  const places = STATES.map(of);
  const start = places[0] ?? { x: 0, y: 0 };
  let out = children;
  for (const [i, to] of places.entries()) {
    const from = places[i - 1] ?? to;
    const [x, y] = [to.x - from.x, to.y - from.y];
    if (x === 0 && y === 0) continue;
    out = (
      <g
        class="riverg-move"
        data-after={i - 1}
        style={{ "--to": `translate(${x}px, ${y}px)` }}
      >
        {out}
      </g>
    );
  }
  return <g transform={`translate(${start.x} ${start.y})`}>{out}</g>;
}

const Face = ({ kind, rower }: { kind: Kind; rower?: boolean }) => (
  <svg viewBox="-0.5 -0.5 1 1" aria-hidden="true">
    <Who kind={kind} rower={rower} />
  </svg>
);

export default function RiverGuide({ locale }: GuideProps) {
  const down = downOf(DEMO);
  const boat = (p: Play) => boatAt(DEMO, p.at.boat);
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <svg
          class="riverg"
          viewBox={`${-PAD} ${-PAD} ${W + 2 * PAD} ${down + 2 * PAD}`}
          aria-hidden="true"
        >
          <Land d={DEMO} down={down} />
          <Moving of={(p) => arrowAt(DEMO, p.at.boat)}>
            <Arrow />
          </Moving>
          <Moving of={boat}>
            <Seats d={DEMO} taken={1} />
          </Moving>
          {DEMO.who.map((k) => (
            <Moving key={k} of={(p) => placeOf(DEMO, p, k)}>
              <Who kind={k} rower={DEMO.rowers.includes(k)} />
            </Moving>
          ))}
          <Moving of={boat}>
            <Hull d={DEMO} />
          </Moving>
          <rect
            data-check-at
            x={W / 2 - 1}
            y={down / 2 - 1}
            width={2}
            height={2}
            fill="none"
          />
          {/* Where the hand goes: places that stay put */}
          {TAPS.map((id, i) => {
            const now = STATES[i] as Play;
            const s = STEPS[i];
            const at =
              s === "go" || s === undefined
                ? arrowAt(DEMO, now.at.boat)
                : placeOf(DEMO, now, s);
            return TAPS.indexOf(id) < i ? null : (
              <rect
                key={id}
                data-tap={id}
                x={at.x - 0.4}
                y={at.y - 0.4}
                width={0.8}
                height={0.8}
                fill="none"
              />
            );
          })}
        </svg>
      </TapDemo>
      <ul class="guide-rules">
        <li>
          <span class="riverg-strip">
            <Face kind="man" rower />
          </span>
          <span>{RULES.row[locale]}</span>
        </li>
        <li>
          <span class="riverg-strip is-pair">
            <Face kind="goat" />
            <Face kind="cabbage" />
          </span>
          <span>{RULES.pair[locale]}</span>
        </li>
      </ul>
    </>
  );
}
