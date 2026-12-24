import {
  type Cut,
  optionsOf,
  type SolidName,
  shapeOf,
} from "../../../core/types/slice-sim.ts";
import {
  Finger,
  Marks,
  RuleRow,
  Stage,
  TurnSigns,
  useFrame,
} from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import { DEMO, FRAMES, RULES, TEXT } from "./guide-data";
import { LINE, OPEN, WHOLE } from "./logic.ts";
import { Shape, SolidPicture } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The slice guide: the hand answers one question, the first time by how the cut
// looks from the side; under it the rules with a picture each.

const OPTIONS = optionsOf(DEMO);
/** From one option to the next (px), as in guide.css. */
const STEP = 60;

function Demo() {
  const i = useFrame(FRAMES);
  const f = FRAMES[i];
  if (!f) return null;
  return (
    <Stage solved={f.solved}>
      <div class="sliceg-play">
        <SolidPicture
          solid={DEMO.solid}
          cut={DEMO.cut}
          stage={f.stage}
          width={170}
        />
        <div class="sliceg-options">
          {OPTIONS.map((shape, n) => {
            const isPicked = f.pick === n;
            return (
              <span
                key={n}
                class={`sliceg-option ${isPicked ? "is-on" : ""} ${isPicked && f.isWrong ? "is-wrong anim-shake" : ""} ${isPicked && f.solved ? "is-right" : ""}`}
              >
                <Shape shape={shape} />
              </span>
            );
          })}
          <Finger x={f.hand * STEP + 28} y={36} isDown={f.isDown} />
        </div>
      </div>
    </Stage>
  );
}

const LEVEL: Cut = { n: [0, 0, 1], d: 0 };
const UPRIGHT: Cut = { n: [1, 0, 0], d: 0 };
const CORNER: Cut = { n: [1, 1, 1], d: 0.9 };

/** A solid and the shape of its cut. */
const Pair = (props: { solid: SolidName; cut: Cut; stage?: number }) => (
  <span class="sliceg-pair">
    <SolidPicture {...props} width={66} />
    <span class="sliceg-small">
      <Shape shape={shapeOf(props.solid, props.cut)} />
    </span>
  </span>
);

const TRIANGLE = shapeOf("cube", CORNER);

export default function SliceGuide({ locale }: GuideProps) {
  return (
    <div class="sliceg">
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules isog-rules">
        <RuleRow text={RULES.level[locale]}>
          <Pair solid="cone" cut={LEVEL} stage={WHOLE} />
        </RuleRow>
        <RuleRow text={RULES.upright[locale]}>
          <Pair solid="cone" cut={UPRIGHT} stage={WHOLE} />
        </RuleRow>
        <RuleRow text={RULES.edges[locale]}>
          <Pair solid="cube" cut={CORNER} stage={LINE} />
        </RuleRow>
        <RuleRow text={RULES.same[locale]}>
          <span class="sliceg-same">
            <Shape shape={TRIANGLE} />
            <span>=</span>
            <Shape shape={TRIANGLE} />
          </span>
        </RuleRow>
        <RuleRow text={RULES.turn[locale]}>
          <TurnSigns />
        </RuleRow>
        <RuleRow text={RULES.check[locale]}>
          <span class="isog-right">
            {locale === "vi" ? "Đúng 2/3 câu" : "2 of 3 right"}
          </span>
        </RuleRow>
        <RuleRow text={RULES.go[locale]}>
          <Marks />
        </RuleRow>
        <RuleRow text={RULES.hint[locale]}>
          <SolidPicture solid="cone" cut={LEVEL} stage={OPEN} width={66} />
        </RuleRow>
      </ul>
    </div>
  );
}
