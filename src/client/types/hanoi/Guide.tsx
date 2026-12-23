import type { ComponentChildren } from "preact";
import { DragDemo } from "../../help/DragDemo";
import type { GuideProps } from "../registry";
import {
  DEMO,
  KINDS,
  type Leg,
  PAUSE,
  RULES,
  SCENE,
  type Strip,
  TAPS,
  TEXT,
} from "./guide-data";
import {
  AIR,
  barOf,
  COL,
  heightOf,
  isSettled,
  PEGS,
  pegX,
  placeOf,
  W,
} from "./logic.ts";
import { Disc, Outlined, Pegs, Picture, Tick } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "hanoi" guide: a small tower and its goal, drawn with the game's own
// pieces. The hand lifts and lands the discs, once onto a smaller one; then a
// strip per rule.

const N = DEMO.start.length;

/** The children, moved on by every leg of the way. */
function Way({
  legs,
  children,
}: {
  legs: readonly Leg[];
  children: ComponentChildren;
}) {
  let out = children;
  for (const { k, wait, dx, dy, pull } of legs)
    out = pull ? (
      <g data-pull={k} data-dx={dx}>
        {out}
      </g>
    ) : (
      <g
        class="hanoig-leg"
        data-after={k}
        style={{ "--to": `translate(${dx}px, ${dy}px)`, "--wait": `${wait}ms` }}
      >
        {out}
      </g>
    );
  return <>{out}</>;
}

function Rule({ strip: { s, up, over = 0, look } }: { strip: Strip }) {
  const n = s.length;
  const isTick = look === "tick";
  // The tick's strip looks at one peg only, so that it is large enough.
  const box = isTick
    ? `0 ${barOf(n) - 1.02} ${COL} ${heightOf(n) - barOf(n) + 1.02}`
    : `0 0 ${2 * COL} ${heightOf(n)}`;
  const at = (k: number) =>
    k === up ? { x: pegX(over), y: AIR } : placeOf(s, k);
  return (
    <svg class={`hanoig-strip is-${look}`} viewBox={box} aria-hidden="true">
      <Pegs n={n} />
      {look === "ways" &&
        [0, 1].map((p) => {
          const { x, y } = placeOf(s, 0, p);
          return (
            <g key={p} transform={`translate(${x} ${y})`}>
              <Outlined k={0} n={n} cls="hanoi-way" />
            </g>
          );
        })}
      {[...s].map((_, k) => (
        <g key={k} transform={`translate(${at(k).x} ${at(k).y})`}>
          <Disc k={k} n={n}>
            {look === "bad" && k === up && (
              <Outlined k={k} n={n} cls="hanoi-bad" />
            )}
            {isTick && k === n - 1 && <Tick />}
          </Disc>
        </g>
      ))}
      {look === "go" && (
        <path
          class="hanoig-arrow"
          d={`M${pegX(0) + 0.72} ${AIR}H${pegX(1) + 0.3}M${pegX(1)} ${AIR - 0.24}L${pegX(1) + 0.3} ${AIR}L${pegX(1)} ${AIR + 0.24}`}
        />
      )}
    </svg>
  );
}

export default function HanoiGuide({ locale }: GuideProps) {
  return (
    <>
      <DragDemo
        locale={locale}
        text={TEXT}
        taps={TAPS}
        kinds={KINDS}
        bands={PAUSE}
      >
        <div class="hanoig-demo">
          <div class="hanoig-goal">
            <span>{locale === "vi" ? "Đích" : "Goal"}</span>
            <Picture s={DEMO.goal} />
          </div>
          <svg
            class="hanoig-board"
            viewBox={`0 0 ${W} ${heightOf(N)}`}
            aria-hidden="true"
          >
            <Pegs n={N} />
            {SCENE.ways.map(({ k, disc, at }) => (
              <g key={k} class="hanoig-ways" data-after={k} data-until={k + 1}>
                {at.map(({ x, y }) => (
                  <g key={x} transform={`translate(${x} ${y})`}>
                    <Outlined k={disc} n={N} cls="hanoi-way" />
                  </g>
                ))}
              </g>
            ))}
            {[...DEMO.start].map((_, disc) => {
              const { x, y } = placeOf(DEMO.start, disc);
              return (
                <Way key={disc} legs={SCENE.legs[disc] ?? []}>
                  <g transform={`translate(${x} ${y})`}>
                    <Disc k={disc} n={N}>
                      {SCENE.bad.map(
                        (b) =>
                          b.disc === disc && (
                            <g key={b.k} class="hanoig-bad" data-after={b.k}>
                              <Outlined k={disc} n={N} cls="hanoi-bad" />
                            </g>
                          ),
                      )}
                      {isSettled(DEMO.start, DEMO.goal, disc) && <Tick />}
                      {SCENE.ticks.map(
                        (q) =>
                          q.disc === disc && (
                            <g key={q.k} class="hanoig-tick" data-after={q.k}>
                              <Tick />
                            </g>
                          ),
                      )}
                    </Disc>
                  </g>
                </Way>
              );
            })}
            {/* Where the hand goes: the pegs, which stay put */}
            {Array.from({ length: PEGS }, (_, p) => (
              <rect
                key={p}
                data-tap={`p${p}`}
                x={p * COL}
                y={barOf(N) - 0.3}
                width={COL}
                height={1}
                fill="none"
              />
            ))}
            <rect
              data-check-at
              x={0}
              y={0}
              width={W}
              height={barOf(N)}
              fill="none"
            />
          </svg>
        </div>
      </DragDemo>
      <ul class="guide-rules">
        {RULES.map(({ text, strip }) => (
          <li key={text.en}>
            <Rule strip={strip} />
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
