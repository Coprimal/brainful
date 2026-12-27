import { Fragment } from "preact";
import { useId, useMemo } from "preact/hooks";
import type { Paper } from "../../../core/types/ink-sim.ts";
import { GuideTabs } from "../../help/GuideTabs";
import { Hand, SignMark, Stage, useFrame } from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import {
  BOARD,
  dayName,
  IDEA,
  type Picture,
  pictureOf,
  REACH,
  REACH_AGES,
  REACH_SHOTS,
  type Rule,
  rulesOf,
  SHOTS,
  STORY,
  TABS,
  TEXT,
} from "./guide-data";
import type { Setup } from "./logic.ts";
import { Drop, Reach, Scene } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The Days Ago guide in three tabs: what happened to the paper, the task and the
// win; how far ink goes, with a picture per rule; a small board with its drops
// below, drawn as in the game, where the hand first puts a drop on a wrong cell.
// In px, as the hand is.

type Lang = Pick<GuideProps, "locale">;

/** Room for the frame's line (px). */
const EDGE = 2;

const DEMO_CELL = 29;
const DEMO_W = BOARD.w * DEMO_CELL + 2 * EDGE;
const PICK = 28;
const PICK_GAP = 8;
const PICK_Y = BOARD.h * DEMO_CELL + 2 * EDGE + 7;
/** The left side of a drop below the board. */
const pickX = (k: number) =>
  (DEMO_W + PICK_GAP) / 2 + (k - BOARD.ages.length / 2) * (PICK + PICK_GAP);

/** Of the pictures of the story and the rules. */
const CELL = 22;
const GAP = 20;
const RULE_W = 2 * (3 * CELL + 2 * EDGE) + GAP;
const WORD_H = 18;

/** A paper as the game draws it, its corner at `x`, `EDGE`. */
function Sheet({
  paper,
  setup,
  ago,
  cell = CELL,
  x = EDGE,
}: {
  paper: Paper;
  setup: Setup;
  ago?: number;
  cell?: number;
  x?: number;
}) {
  const clip = useId();
  const frame = { width: paper.w, height: paper.h, rx: 0.16 };
  return (
    <g transform={`translate(${x} ${EDGE}) scale(${cell})`}>
      <clipPath id={clip}>
        <rect {...frame} />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <rect class="bf-bg" {...frame} />
        <Scene paper={paper} setup={setup} ago={ago} />
      </g>
      <rect class="bf-outline" {...frame} />
    </g>
  );
}

const Arrow = ({ x, y }: { x: number; y: number }) => (
  <path
    class="inkg-arrow"
    d="M-4.500 0H4.500M1 -3.500L4.500 0L1 3.500"
    transform={`translate(${x} ${y})`}
  />
);

const STORY_CELLS = STORY.map(({ picture }) => pictureOf(picture));
const STORY_CELL = 16;
const STORY_STEP = 5 * STORY_CELL + 2 * EDGE + GAP;
const STORY_W = STORY.length * STORY_STEP - GAP;
const STORY_H = 5 * STORY_CELL + 2 * EDGE;

/** What happened, day by day, and in words with the task and the win. */
const Idea = ({ locale }: Lang) => (
  <div class="inkg-idea">
    <svg
      class="inkg-story"
      viewBox={`0 0 ${STORY_W} ${STORY_H + WORD_H}`}
      aria-hidden="true"
    >
      {STORY.map(({ day, picture }, i) => (
        <g key={day.en} transform={`translate(${i * STORY_STEP} 0)`}>
          <Sheet
            {...picture}
            paper={STORY_CELLS[i] as Paper}
            cell={STORY_CELL}
          />
          <text x={(STORY_STEP - GAP) / 2} y={STORY_H + WORD_H / 2 + 1}>
            {day[locale]}
          </text>
          {i > 0 && <Arrow x={-GAP / 2} y={STORY_H / 2} />}
        </g>
      ))}
    </svg>
    <dl>
      {IDEA.map(({ name, text }) => (
        <div key={name.en}>
          <dt>{name[locale]}</dt>
          <dd>{text[locale]}</dd>
        </div>
      ))}
    </dl>
  </div>
);

const REACH_CELL = 16;
const REACH_H = (2 * Math.max(...REACH_AGES) + 1) * REACH_CELL;
const REACH_GAP = 24;
const REACH_W = REACH_AGES.reduce(
  (sum, age) => sum + (2 * age + 1) * REACH_CELL + REACH_GAP,
  -REACH_GAP,
);

/** Drops 1, 2 and 3 in turn, with the cells to count (REACH_SHOTS). */
const Far = ({ locale }: Lang) => {
  const now = REACH_SHOTS[useFrame(REACH_SHOTS)];
  if (!now) return null;
  let x = -REACH_GAP;
  return (
    <div class="inkg-far">
      <svg
        viewBox={`0 ${-WORD_H} ${REACH_W} ${REACH_H + WORD_H}`}
        aria-hidden="true"
      >
        {REACH_AGES.map((age, k) => {
          const side = (2 * age + 1) * REACH_CELL;
          x += REACH_GAP;
          const at = `translate(${x} ${(REACH_H - side) / 2})`;
          x += side;
          return (
            <g key={age} transform={at}>
              <text
                class={k > now.k ? "is-off" : undefined}
                x={side / 2}
                y={-6}
              >
                {dayName(age)[locale]}
              </text>
              <g transform={`scale(${REACH_CELL})`}>
                <Reach
                  age={age}
                  days={k < now.k ? age : k > now.k ? -1 : now.days}
                  no={k === now.k ? now.no : age}
                />
              </g>
            </g>
          );
        })}
      </svg>
      <p>{REACH[now.k]?.[locale]}</p>
    </div>
  );
};

function Demo() {
  const i = useFrame(SHOTS);
  const f = SHOTS[i];
  if (!f) return null;
  const { tap, setup, chosen } = f;
  // Low on the cell, so what stands there stays in sight.
  const finger =
    "pick" in tap
      ? { x: pickX(tap.pick) + PICK / 2, y: PICK_Y + 0.65 * PICK }
      : {
          x: EDGE + ((tap.cell % BOARD.w) + 0.5) * DEMO_CELL,
          y: EDGE + (Math.floor(tap.cell / BOARD.w) + 0.65) * DEMO_CELL,
        };
  return (
    <Stage solved={f.solved}>
      <svg
        class={f.isDown ? "inkg-demo is-down" : "inkg-demo"}
        viewBox={`0 0 ${DEMO_W} ${PICK_Y + PICK + 1}`}
        aria-hidden="true"
      >
        <Sheet paper={BOARD} setup={setup} cell={DEMO_CELL} />
        {BOARD.ages.map((age, k) => {
          const isUsed = setup[k] !== null;
          return (
            <g
              key={k}
              class={`inkg-pick${isUsed ? " is-used" : k === chosen ? " is-chosen" : ""}`}
              transform={`translate(${pickX(k)} ${PICK_Y})`}
            >
              <rect width={PICK} height={PICK} rx={7} />
              <g transform={`translate(${PICK / 2} ${PICK / 2 + 1}) scale(27)`}>
                <Drop age={age} kind={isUsed ? "used" : undefined} />
              </g>
            </g>
          );
        })}
        <Hand p={finger} isBack={i === 0} />
      </svg>
    </Stage>
  );
}

/** The line of days under a picture, its knob on the day shown. */
function DayLine({
  picture,
  x,
  y,
}: {
  picture: Picture;
  x: number;
  y: number;
}) {
  const oldest = picture.ages[0] as number;
  const width = 2 * CELL;
  const at = width * (1 - (picture.ago ?? 0) / oldest);
  return (
    <g class="inkg-days" transform={`translate(${x + CELL / 2} ${y})`}>
      <path d={`M0 0H${width}M0 -4V4M${width} -4V4`} />
      <g transform={`translate(${at} 0)`}>
        <rect class="inkg-knob" x={-7} y={-8} width={14} height={16} rx={4.5} />
        <path d="M-2 -3V3M2 -3V3" />
      </g>
    </g>
  );
}

const DAYS_H = 24;

/** A rule's picture; of two, an arrow leads from what was to what is. */
function Strip({ pictures, sign }: Rule) {
  const papers = pictures.map(pictureOf);
  const width = (papers[0] as Paper).w * CELL + 2 * EDGE;
  const height = (papers[0] as Paper).h * CELL + 2 * EDGE;
  // One alone stands in the middle, over and under the others.
  const left = (RULE_W - pictures.length * (width + GAP) + GAP) / 2;
  return (
    <svg
      class="inkg-strip"
      viewBox={`0 0 ${RULE_W} ${height + (sign === "days" ? DAYS_H : 0)}`}
      aria-hidden="true"
    >
      {pictures.map((picture, i) => {
        const x = left + i * (width + GAP) + EDGE;
        return (
          <g key={i}>
            <Sheet {...picture} paper={papers[i] as Paper} x={x} />
            {sign === "days" && (
              <DayLine picture={picture} x={x} y={height + DAYS_H / 2 + 2} />
            )}
          </g>
        );
      })}
      {pictures.length > 1 && <Arrow x={RULE_W / 2} y={height / 2} />}
      {sign === "no" && (
        <SignMark
          sign={{ kind: "no", at: 0, z: 0 }}
          at={() => ({ x: left + EDGE + 2.5 * CELL, y: EDGE + 0.5 * CELL })}
          size={0.65}
        />
      )}
      {sign === "way" && (
        <path
          class="inkg-way"
          d="M0.5 0.95V0.5H2.5V1.6M2.25 1.35L2.5 1.6L2.75 1.35"
          transform={`translate(${left + EDGE} ${EDGE}) scale(${CELL})`}
        />
      )}
    </svg>
  );
}

const Rules = ({ rules, locale }: Lang & { rules: readonly Rule[] }) => (
  <ul class="guide-rules">
    {rules.map((rule) => (
      <li key={rule.text.en}>
        <Strip {...rule} />
        <span>{rule.text[locale]}</span>
      </li>
    ))}
  </ul>
);

export default function InkGuide({ locale, data }: GuideProps) {
  const rules = useMemo(() => rulesOf(data), [data]);
  // The line of days is something to use; the others are about the ink.
  const isUse = ({ sign }: Rule) => sign === "days";
  const tabs = [
    <Idea key="idea" locale={locale} />,
    <Fragment key="ink">
      <Far locale={locale} />
      <Rules rules={rules.filter((r) => !isUse(r))} locale={locale} />
    </Fragment>,
    <Fragment key="play">
      <div class="demo inkg">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <Rules rules={rules.filter(isUse)} locale={locale} />
    </Fragment>,
  ];
  return (
    <GuideTabs id="inkg" names={TABS} locale={locale}>
      {(on) => tabs[on]}
    </GuideTabs>
  );
}
