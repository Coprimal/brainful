import type { ComponentChildren } from "preact";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { DEMO, RULES, STATES, STEPS, TAPS, TEXT } from "./guide-data";
import {
  BEAM_Y,
  downOf,
  HALF,
  type Picture,
  type Play,
  pictureOf,
  SCALE_H,
  type ScalesData,
  startOf,
  trayOf,
  W,
} from "./logic.ts";
import { Beam, Pan, Stand, Weight } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "scales" guide: a small made-up scale and its tray, drawn with the
// game's own pieces. Each tap picks or places a weight as the game would
// (guide-data.ts), and the scale leans with it. Under it, the two rules.

const PICTURES = STATES.map((s) => pictureOf(DEMO, s));
const PAD = 0.08;

/** What `of` gives for the start, moved on by every tap that changes it. */
function Moving({
  of,
  children,
}: {
  of: (pic: Picture) => { x?: number; y?: number; turn?: number };
  children: ComponentChildren;
}) {
  const looks = PICTURES.map((pic) => ({ x: 0, y: 0, turn: 0, ...of(pic) }));
  const start = looks[0] ?? { x: 0, y: 0, turn: 0 };
  // Around the weight, the last move outside: turns and moves never mix here.
  let out = children;
  for (const [i, to] of looks.entries()) {
    const from = looks[i - 1] ?? to;
    const [x, y, turn] = [to.x - from.x, to.y - from.y, to.turn - from.turn];
    if (x === 0 && y === 0 && turn === 0) continue;
    out = (
      <g
        class="scalesg-move"
        data-after={i - 1}
        style={{
          "--to": turn ? `rotate(${turn}deg)` : `translate(${x}px, ${y}px)`,
        }}
      >
        {out}
      </g>
    );
  }
  return (
    <g transform={`translate(${start.x} ${start.y}) rotate(${start.turn})`}>
      {out}
    </g>
  );
}

/** A small scale that stands still, for a rule. */
function Strip({ d, play }: { d: ScalesData; play: Play }) {
  const pic = pictureOf(d, play);
  const s = pic.scales[0];
  if (!s) return null;
  return (
    <svg
      class={s.level ? "scalesg-strip is-level" : "scalesg-strip"}
      viewBox={`0 0.55 ${W} ${SCALE_H - 0.5}`}
      aria-hidden="true"
    >
      <Stand />
      {(["L", "R"] as const).map((pan, j) => (
        <g key={pan} transform={`translate(${s[pan].x} ${s[pan].y})`}>
          <Pan total={s.sums[j]} />
        </g>
      ))}
      <g transform={`translate(${W / 2} ${BEAM_Y}) rotate(${s.lean})`}>
        <Beam />
      </g>
      {pic.fixed.map(({ n, at }, i) => (
        <g key={i} transform={`translate(${at.x} ${at.y}) scale(${at.size})`}>
          <Weight n={n} fixed />
        </g>
      ))}
      {pic.pool.map((at, k) => (
        <g key={k} transform={`translate(${at.x} ${at.y}) scale(${at.size})`}>
          <Weight n={d.pool[k] ?? 0} />
        </g>
      ))}
    </svg>
  );
}

const LEANING: ScalesData = { scales: [{ left: [5], right: [2] }], pool: [] };

export default function ScalesGuide({ locale }: GuideProps) {
  const box = `${-PAD} ${0.4 - PAD} ${W + 2 * PAD} ${downOf(DEMO) - 0.4 + 2 * PAD}`;
  const tray = trayOf(DEMO);
  const start = PICTURES[0] as Picture;
  return (
    <>
      <TapDemo locale={locale} text={TEXT} taps={TAPS}>
        <svg class="scalesg" viewBox={box} aria-hidden="true">
          <Stand />
          {(["L", "R"] as const).map((pan) => (
            <Moving key={pan} of={(p) => p.scales[0]?.[pan] ?? {}}>
              <Pan />
              <path
                class="scalesg-level"
                data-after={STEPS.length - 1}
                d={`M${0.07 - HALF} 0.07H${HALF - 0.07}M0 0.14V0.34`}
              />
            </Moving>
          ))}
          <g transform={`translate(${W / 2} ${BEAM_Y})`}>
            <Moving of={(p) => ({ turn: p.scales[0]?.lean })}>
              <Beam>
                <path
                  class="scalesg-level"
                  data-after={STEPS.length - 1}
                  d="M-1.95 0H1.95"
                />
              </Beam>
            </Moving>
          </g>
          <rect
            class="scalesg-tray"
            y={tray.y}
            width={W}
            height={tray.h}
            rx={0.2}
          />
          {start.fixed.map(({ n, at }, i) => (
            <Moving key={i} of={(p) => p.fixed[i]?.at ?? {}}>
              <g transform={`scale(${at.size})`}>
                <Weight n={n} fixed />
              </g>
            </Moving>
          ))}
          {start.pool.map((at, k) => (
            <Moving key={k} of={(p) => p.pool[k] ?? {}}>
              <g transform={`scale(${at.size})`}>
                <Weight n={DEMO.pool[k] ?? 0} />
                <rect
                  class="scalesg-picked"
                  data-during={STEPS.findIndex((s) => s.k === k)}
                  x={-0.54}
                  y={-0.54}
                  width={1.08}
                  height={1.08}
                  rx={0.2}
                />
              </g>
            </Moving>
          ))}
          <rect
            data-check-at
            x={W / 2 - 1}
            y={0.5}
            width={2}
            height={1.6}
            fill="none"
          />
          {/* Where the hand goes: places that stay put */}
          {start.pool.map((at, k) => (
            <rect
              key={k}
              data-tap={`w${k}`}
              x={at.x - 0.4}
              y={at.y - 0.4}
              width={0.8}
              height={0.8}
              fill="none"
            />
          ))}
          {(["L", "R"] as const).map((pan) => (
            <rect
              key={pan}
              data-tap={pan}
              x={(start.scales[0]?.[pan].x ?? 0) + (pan === "L" ? 0.4 : 0.1)}
              y={1.1}
              width={0.8}
              height={0.8}
              fill="none"
            />
          ))}
        </svg>
      </TapDemo>
      <ul class="guide-rules">
        <li>
          <Strip d={LEANING} play={startOf(LEANING)} />
          <span>{RULES.lean[locale]}</span>
        </li>
        <li>
          <Strip d={DEMO} play={STATES[STATES.length - 1] as Play} />
          <span>{RULES.level[locale]}</span>
        </li>
      </ul>
    </>
  );
}
