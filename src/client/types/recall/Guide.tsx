import { useContext, useEffect, useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import { fitStage } from "../../help/fitStage";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { DEMO, FRAMES, RULES, type Rule } from "./guide-data";
import { isSolved, litOf, orderOf } from "./logic.ts";
import { Cross, Tile } from "./Tile.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The recall guide: a short game that plays itself on the game's own board,
// one wrong tap included, then the rules, each with a small picture.

const { size } = DEMO;
const LAST = FRAMES.length - 1;
/** Where the hand waits while the board shows a round, in squares. */
const BESIDE = { x: size + 0.35, y: size - 0.7 };

/** The index of the frame to show; loops, and starts over on Replay. */
function useFrame(): number {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const [i, setI] = useState(calm ? LAST : 0);
  useEffect(() => {
    if (!calm) setI(0);
  }, [replay, calm]);
  useEffect(() => {
    if (calm) return;
    const next = i === LAST ? 0 : i + 1;
    const timer = setTimeout(() => setI(next), FRAMES[i]?.ms ?? 0);
    return () => clearTimeout(timer);
  }, [i, replay, calm]);
  return i;
}

function Demo() {
  const { play, at, down } = FRAMES[useFrame()] ?? FRAMES[0];
  const lit = down ? at : litOf(DEMO, play);
  const isWrong = play.phase === "wrong";
  const hand =
    at === null
      ? BESIDE
      : { x: (at % size) + 0.5, y: Math.floor(at / size) + 0.55 };
  return (
    <div class="demo">
      <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
        <div class="recallg">
          <span class="recallg-dots">
            {orderOf(DEMO, play).map((square, i) => (
              <i key={square} class={i < play.taps.length ? "is-on" : ""} />
            ))}
          </span>
          <div class={`recallg-board ${isWrong ? "anim-shake" : ""}`}>
            <Grid
              w={size}
              h={size}
              class={play.phase === "turn" ? "is-turn" : ""}
              renderCell={(x, y) => {
                const on = lit === y * size + x;
                return (
                  <>
                    <Tile
                      class={`${on ? "is-lit" : ""} ${on && isWrong ? "is-wrong" : ""}`}
                    />
                    {on && isWrong && <Cross />}
                  </>
                );
              }}
            />
            <span
              class="recallg-hand"
              style={{
                transform: `translate(calc(var(--c) * ${hand.x}), calc(var(--c) * ${hand.y}))`,
              }}
            >
              <span class={down ? "is-down" : ""}>
                <Glove />
              </span>
            </span>
          </div>
          <span class={`demo-check ${isSolved(DEMO, play) ? "is-on" : ""}`}>
            <span class="demo-check__badge">
              <Icon name="check" size={22} />
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Three squares in a row, or the dots of a round, or the clock. */
function Strip({ rule }: { rule: Rule }) {
  if (rule === "wrong") return <Icon name="clock" size={24} />;
  if (rule === "more")
    return (
      <span class="recallg-dots">
        {[0, 1, 2].map((i) => (
          <i key={i} class={i < 2 ? "is-on" : ""} />
        ))}
      </span>
    );
  return (
    <svg
      class={`recallg-row ${rule === "tap" ? "is-turn" : ""}`}
      viewBox="0 0 3 1"
      aria-hidden="true"
    >
      {[0, 1, 2].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <Tile class={rule === "watch" && x === 1 ? "is-lit" : ""} />
        </g>
      ))}
    </svg>
  );
}

export default function RecallGuide({ locale }: GuideProps) {
  return (
    <>
      <Demo />
      <ul class="guide-rules">
        {RULES.map(({ rule, text }) => (
          <li key={rule}>
            <span class="recallg-strip">
              <Strip rule={rule} />
            </span>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
