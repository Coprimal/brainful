import type { ComponentChildren } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import type { Picture as PictureData } from "../../../core/types/matrix-sim.ts";
import { fitStage } from "../../help/fitStage";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { DEMO, FRAMES, RULES, TEXT } from "./guide-data";
import { QuestionGrid } from "./QuestionGrid.tsx";
import { Tile } from "./Shapes.tsx";
import { rightText } from "./words.ts";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The matrix guide: a round of two questions that plays itself on the game's
// own drawings, one wrong pick included, then a strip per rule.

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

/** The numbers of the questions, as above the board. */
const Marks = ({ on, at }: { on: readonly boolean[]; at?: number }) => (
  <span class="mxg-marks">
    {on.map((isOn, i) => (
      <i key={i} class={`${isOn ? "is-on" : ""} ${i === at ? "is-at" : ""}`}>
        {i + 1}
      </i>
    ))}
  </span>
);

function Demo({ locale }: GuideProps) {
  const f = useFrame();
  const q = f && DEMO.questions[f.at];
  if (!q) return null;
  const mine = f.picks[f.at];
  const [col, row] = [f.hand % 3, Math.floor(f.hand / 3)];
  return (
    <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
      <div class="mxg">
        <div class="mxg-top">
          <Marks on={f.picks.map((p) => p !== null)} at={f.at} />
          {f.right !== null && (
            <span class="mxg-right">
              {rightText(f.right, f.picks.length, locale)}
            </span>
          )}
        </div>
        <div class="mxg-play">
          <div class={f.right !== null ? "mxg-grid anim-shake" : "mxg-grid"}>
            <QuestionGrid
              cells={q.cells}
              pick={typeof mine === "number" ? q.options[mine] : undefined}
              cellMax={60}
            />
          </div>
          <div class="mxg-options">
            {q.options.map((p, i) => (
              <span key={i} class={i === mine ? "is-mine" : ""}>
                <Tile p={p} />
              </span>
            ))}
            <span
              class="mxg-hand"
              style={{
                transform: `translate(calc((var(--c) + 6px) * ${col} + var(--c) * 0.5), calc((var(--c) + 6px) * ${row} + var(--c) * 0.6))`,
              }}
            >
              <span class={f.down ? "is-down" : ""}>
                <Glove />
              </span>
            </span>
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

const Row = ({ list }: { list: readonly PictureData[] }) => (
  <span class="mxg-row">
    {list.map((p, i) => (
      <Tile key={i} p={p} />
    ))}
  </span>
);

const Rule = (props: { text: string; children: ComponentChildren }) => (
  <li>
    <span class="mxg-strip" aria-hidden="true">
      {props.children}
    </span>
    <span>{props.text}</span>
  </li>
);

export default function MatrixGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="demo">
        <Demo locale={locale} />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules">
        <Rule text={RULES.lines[locale]}>
          <svg class="mxg-lines" viewBox="0 0 3 3" aria-hidden="true">
            <path d="M1 0V3M2 0V3M0 1H3M0 2H3" />
            <rect x={0.1} y={2.1} width={2.8} height={0.8} rx={0.25} />
            <rect x={2.1} y={0.1} width={0.8} height={2.8} rx={0.25} />
          </svg>
        </Rule>
        <Rule text={RULES.one[locale]}>
          <Row
            list={[
              { shape: "star" },
              { shape: "square", fill: 1 },
              { shape: "circle", size: 0 },
              { shape: "circle", count: 2 },
              { shape: "arrow", turn: 1 },
            ]}
          />
        </Rule>
        <Rule text={RULES.dots[locale]}>
          <span class="mxg-sum">
            <Tile p="**.." />+<Tile p="..*." />=<Tile p="***." />
          </span>
        </Rule>
        <Rule text={RULES.check[locale]}>
          <span class="mxg-right">{rightText(2, 3, locale)}</span>
        </Rule>
        <Rule text={RULES.back[locale]}>
          <Marks on={[true, true, true]} at={1} />
        </Rule>
      </ul>
    </>
  );
}
