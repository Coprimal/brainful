import { useMemo } from "preact/hooks";
import { parseLoft } from "../../../core/types/bubble-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
import { GuideTabs } from "../../help/GuideTabs";
import {
  Hand,
  RuleRow,
  SignMark,
  Stage,
  TurnSigns,
  useFrame,
} from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import {
  type Lesson,
  lessonsOf,
  pictureOf,
  type Rule,
  TURN_BOARD,
} from "./guide-data";
import { itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

type Lang = Pick<GuideProps, "locale">;

// The Bubbles guide in two tabs, the bubble and the crates: a small board drawn
// as in the game, where the hand also taps what can't be done from there; below
// it a picture per rule.

function Demo({ lesson: { board, frames } }: { lesson: Lesson }) {
  const i = useFrame(frames);
  // The picture keeps its size from the first step to the last.
  const fit = useMemo(
    () =>
      frames.flatMap(({ state, moves }) =>
        itemsOf(board, state, moves).map(({ box }) => box),
      ),
    [board, frames],
  );
  const f = frames[i];
  if (!f) return null;
  const { state, moves, tap, z, stuck } = f;
  const [x, y] = [tap % board.w, Math.floor(tap / board.w)];
  const bump = stuck ? { letter: stuck, n: i } : null;
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={board.w}
        h={board.h}
        top={topOf(board)}
        items={itemsOf(board, state, moves, bump)}
        mark={under(board, state)}
        scale={0.7}
        fit={fit}
        over={(at) => (
          <>
            {stuck && (
              <SignMark
                sign={{ kind: "no", at: x, z }}
                at={(a, b, c) => at(a, b + y, c)}
              />
            )}
            {/* On the front of the cell, clear of what stands there. */}
            <Hand p={at(x + 0.75, y + 0.8, z)} isBack={i === 0} />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const { loft, state } = pictureOf(rule);
  return (
    <IsoPicture
      w={loft.w}
      h={1}
      top={topOf(loft)}
      items={itemsOf(loft, state, rule.dir)}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

const lessonOf = (lesson: Lesson, locale: Lang["locale"]) => (
  <>
    <div class="demo">
      {/* A new demo per tab: it starts from the beginning */}
      <Demo key={lesson.name.en} lesson={lesson} />
      <p class="demo-text">{lesson.text[locale]}</p>
    </div>
    <ul class="guide-rules isog-rules">
      {lesson.rules.map((rule) => (
        <RuleRow key={rule.text.en} text={rule.text[locale]}>
          <Strip rule={rule} />
        </RuleRow>
      ))}
      <RuleRow text={TURN_BOARD[locale]} isWide={lesson.rules.length % 2 === 0}>
        <TurnSigns />
      </RuleRow>
    </ul>
  </>
);

export default function BubbleGuide({ locale, data }: GuideProps) {
  const lessons = useMemo(
    () => lessonsOf(parseLoft(data)?.crates.length ?? 2),
    [data],
  );
  const [first] = lessons;
  if (!first) return null;
  return (
    <GuideTabs
      id="bubbleg"
      names={lessons.map(({ name }) => name)}
      locale={locale}
    >
      {(on) => lessonOf(lessons[on] ?? first, locale)}
    </GuideTabs>
  );
}
