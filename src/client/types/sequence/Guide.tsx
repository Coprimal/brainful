import type { ComponentChildren } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { stepsOf } from "../../../core/types/sequence-solve.ts";
import { fitStage } from "../../help/fitStage";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { DEMO, FRAMES, RULES, type Tap, TEXT } from "./guide-data";
import { RowLine } from "./RowLine.tsx";
import { rightText } from "./words.ts";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The sequence guide: a round of two rows that plays itself on the game's own
// drawings, one wrong number included, then a strip per rule.

const LAST = FRAMES.length - 1;

/** The frame to show; loops, and starts over on Replay. */
function useFrame() {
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
  return FRAMES[i] ?? FRAMES[0];
}

/** The pad's keys as under the board, six in a row. */
const PAD: readonly Tap[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, "erase", "check"];

/** Where the hand points, from the pad's top left corner. */
function handAt(tap: Tap): string {
  if (tap === "row") return "translate(calc(var(--w) - 24px), -52px)";
  const i = PAD.indexOf(tap);
  return `translate(calc((var(--k) + 5px) * ${i % 6} + var(--k) * 0.5), calc((var(--k) + 5px) * ${Math.floor(i / 6)} + var(--k) * 0.6))`;
}

function Demo({ locale }: GuideProps) {
  const f = useFrame();
  if (!f) return null;
  return (
    <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
      <div class="sqg">
        <div class={f.right !== null ? "anim-shake" : ""}>
          {DEMO.rows.map((row, i) => (
            <div
              key={i}
              class={`sqg-row ${i === f.at ? "is-at" : ""} ${f.solved ? "is-ok" : ""}`}
            >
              <RowLine
                shown={row.shown}
                text={f.typed[i] ?? ""}
                places={5}
                // A look at the steps, as a player would work them out.
                steps={i <= f.at ? stepsOf(row.shown) : undefined}
              />
            </div>
          ))}
        </div>
        <p class="sqg-right">
          {f.right !== null && rightText(f.right, DEMO.rows.length, locale)}
        </p>
        <div class="sqg-pad">
          {PAD.map((key) => (
            <span
              key={key}
              class={`${key === "check" ? "is-check" : ""} ${f.down && f.hand === key ? "is-down" : ""}`}
            >
              {key === "erase" || key === "check" ? (
                <Icon name={key} size={15} />
              ) : (
                key
              )}
            </span>
          ))}
          <div class="sqg-hand" style={{ transform: handAt(f.hand) }}>
            <div class={f.down ? "is-down" : ""}>
              <Glove />
            </div>
          </div>
        </div>
        <span class={f.solved ? "demo-check is-on" : "demo-check"}>
          <span class="demo-check__badge">
            <Icon name="check" size={22} />
          </span>
        </span>
      </div>
    </div>
  );
}

const Rule = (props: { text: string; children: ComponentChildren }) => (
  <li>
    <span class="sqg-strip" aria-hidden="true">
      {props.children}
    </span>
    <span>{props.text}</span>
  </li>
);

const Steps = ({ shown }: { shown: readonly number[] }) => (
  <RowLine shown={shown} text="" places={shown.length} steps={stepsOf(shown)} />
);

export default function SequenceGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="demo">
        <Demo locale={locale} />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules">
        <Rule text={RULES.steps[locale]}>
          <Steps shown={[2, 5, 8]} />
        </Rule>
        <Rule text={RULES.change[locale]}>
          <Steps shown={[1, 2, 4, 7]} />
        </Rule>
        <Rule text={RULES.other[locale]}>
          <span class="sqg-sum">2 + 3 = 5</span>
        </Rule>
        <Rule text={RULES.mixed[locale]}>
          <span class="sqg-mixed">
            <b>1</b>9<b>2</b>8<b>3</b>7
          </span>
        </Rule>
        <Rule text={RULES.check[locale]}>
          <span class="sqg-count">{rightText(2, 3, locale)}</span>
        </Rule>
      </ul>
    </>
  );
}
