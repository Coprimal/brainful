import { HOME_ANGLE, viewSize } from "../../../core/iso.ts";
import { type Row, solidOf } from "../../../core/types/cubes-sim.ts";
import { Drawing, IsoPicture } from "../../board/IsoPicture";
import { GuideTabs } from "../../help/GuideTabs";
import { RuleRow, Stage, TurnSigns, useFrame } from "../../help/IsoDemo";
import { Glove } from "../../help/TraceDemo";
import type { Locale } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { framesOf, type Key, LESSONS, type Lesson, RULES } from "./guide-data";
import { APART, roomOf } from "./logic.ts";
import { Behind, InFront, layerItems, wholeItems } from "./Shapes.tsx";
import { layerText, questionOf } from "./words.ts";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The cubes guide: a tab for each kind of question. In each the hand answers a
// small building, taken apart on the way as a hint does; under it the rules of
// that kind with a picture each.

/** The names of the layers, as they are shown. */
const CAPTION_PX = 12;

/** A building as on the board, whole or taken apart. */
function Building(props: {
  row: Row;
  stage: number;
  width: number;
  /** For the names of the layers; without it they have none. */
  locale?: Locale;
}) {
  const { row, stage, locale } = props;
  const room = roomOf([row]);
  const view = { ...room, angle: HOME_ANGLE };
  const size = viewSize(view, props.width);
  const items = stage < APART ? wholeItems(row, room) : [];
  const look = { row, room, view, stage };
  return (
    <svg
      class="iso__picture"
      viewBox={`${size.x} ${size.y} ${size.width} ${size.height}`}
      style={{
        width: `${props.width}px`,
        "--cubes-caption": `${(CAPTION_PX * size.width) / props.width}px`,
      }}
      aria-hidden="true"
      focusable="false"
    >
      <Behind {...look} />
      <Drawing view={view} items={items} boxes={items.map((i) => i.box)} />
      <InFront
        {...look}
        text={(z, n) => (locale ? layerText(z, n, locale) : "")}
      />
    </svg>
  );
}

/** The keys of the pad, as they stand beside a board. */
const PAD: readonly (Key | "erase")[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0],
  "erase",
  "check",
];

const FRAMES = LESSONS.map(framesOf);

function Demo({ index, locale }: { index: number; locale: Locale }) {
  const frames = FRAMES[index] ?? [];
  const f = frames[useFrame(frames)];
  const row = LESSONS[index]?.row;
  if (!f || !row) return null;
  const at = PAD.indexOf(f.key);
  const [col, line] = [at % 3, Math.floor(at / 3)];
  return (
    <Stage solved={f.solved}>
      <p class="cubesg-question">{questionOf(row)[locale]}</p>
      <div class="cubesg-play">
        <Building row={row} stage={f.stage} width={150} locale={locale} />
        <div class="cubesg-side">
          <span
            class={`cubesg-box ${f.isWrong ? "is-wrong anim-shake" : ""} ${f.solved ? "is-right" : ""}`}
          >
            {f.typed}
          </span>
          <div class="cubesg-pad">
            {PAD.map((key) => (
              <span key={key} class={key === "check" ? "is-check" : undefined}>
                {typeof key === "number" ? key : <Icon name={key} size={13} />}
              </span>
            ))}
            <span
              class="cubesg-hand"
              style={{
                transform: `translate(${col * 30 + 13}px, ${line * 30 + 15}px)`,
              }}
            >
              <span class={f.isDown ? "is-down" : ""}>
                <Glove />
              </span>
            </span>
          </div>
        </div>
      </div>
    </Stage>
  );
}

const Small = ({ row }: { row: Row }) => {
  const { w, d, top } = solidOf(row);
  const room = { w, h: d, top };
  const look = { row, room, stage: 0, text: () => "" };
  return (
    <IsoPicture
      {...room}
      items={wholeItems(row, room)}
      scale={0.42}
      back={(view) => <Behind {...look} view={view} />}
      over={(_, view) => <InFront {...look} view={view} />}
    />
  );
};

/** One layer of a building. */
const Layer = (props: { row: Row; z: number; isCounted?: boolean }) => {
  const { row, z, isCounted = false } = props;
  const { w, d } = solidOf(row);
  return (
    <IsoPicture
      w={w}
      h={d}
      top={1}
      items={layerItems(row, z, isCounted)}
      scale={0.42}
    />
  );
};

const stack = (...heights: string[]): Row => ({ kind: "stack", heights });
const missing = (...heights: string[]): Row => ({ kind: "missing", heights });
const painted = (...heights: string[]): Row => ({
  kind: "painted",
  heights,
  sides: 1,
});
const HOLE: Row = {
  kind: "drilled",
  size: 2,
  holes: [{ axis: "x", a: 1, b: 1 }],
};

/** The numbers of the questions, as above the board. */
const Marks = () => (
  <span class="cubesg-marks">
    {[1, 2, 3].map((n) => (
      <i key={n} class={n === 2 ? "is-at" : undefined}>
        {n}
      </i>
    ))}
  </span>
);

function Rules({ lesson, locale }: { lesson: Lesson; locale: Locale }) {
  switch (lesson.row.kind) {
    case "stack":
      return (
        <>
          <RuleRow text={RULES.under[locale]}>
            <Small row={stack("31")} />
          </RuleRow>
          <RuleRow text={RULES.turn[locale]}>
            <TurnSigns />
          </RuleRow>
          <RuleRow text={RULES.check[locale]}>
            <span class="cubesg-right">
              {locale === "vi" ? "Đúng 2/3 câu" : "2 of 3 right"}
            </span>
          </RuleRow>
          <RuleRow text={RULES.go[locale]}>
            <Marks />
          </RuleRow>
          <RuleRow isWide text={RULES.hint[locale]}>
            <Building row={stack("22", "22")} stage={APART} width={72} />
          </RuleRow>
        </>
      );
    case "missing":
      return (
        <>
          <RuleRow text={RULES.box[locale]}>
            <Small row={missing("12")} />
          </RuleRow>
          <RuleRow text={RULES.gaps[locale]}>
            <Layer row={missing("12")} z={1} />
          </RuleRow>
        </>
      );
    case "painted":
      return (
        <>
          <RuleRow text={RULES.outside[locale]}>
            <Small row={painted("11", "11")} />
          </RuleRow>
          <RuleRow text={RULES.inside[locale]}>
            <Layer row={painted("22", "22")} z={0} />
          </RuleRow>
          <RuleRow isWide text={RULES.dots[locale]}>
            <Layer row={lesson.row} z={0} isCounted />
          </RuleRow>
        </>
      );
    case "drilled":
      return (
        <>
          <RuleRow text={RULES.through[locale]}>
            <Small row={HOLE} />
          </RuleRow>
          <RuleRow text={RULES.cross[locale]}>
            <Layer row={lesson.row} z={1} />
          </RuleRow>
        </>
      );
  }
}

export default function CubesGuide({ locale }: GuideProps) {
  return (
    <div class="cubesg">
      <GuideTabs id="cubes" names={LESSONS.map((l) => l.name)} locale={locale}>
        {(i) => {
          const lesson = LESSONS[i];
          return (
            lesson && (
              <>
                <div class="demo">
                  <Demo key={lesson.id} index={i} locale={locale} />
                  <p class="demo-text">{lesson.text[locale]}</p>
                </div>
                <ul class="guide-rules isog-rules">
                  <Rules lesson={lesson} locale={locale} />
                </ul>
              </>
            )
          );
        }}
      </GuideTabs>
    </div>
  );
}
