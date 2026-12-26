import { useMemo } from "preact/hooks";
import { parseHall } from "../../../core/types/magnet-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
import { HANG } from "../../board/parts/magnet";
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
import { Beam, itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

type Lang = Pick<GuideProps, "locale">;

// The Magnet guide: a small board drawn as in the game. The hand first taps
// what can't be done from there, then plays to the end; below it a picture per
// rule. A level with both kinds of block has a tab for each.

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
  const { state, moves, before, tap, z, stuck } = f;
  const [x, y] = [tap % board.w, Math.floor(tap / board.w)];
  const bump = stuck ? { letter: stuck, n: i } : null;
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={board.w}
        h={board.h}
        top={topOf(board)}
        items={itemsOf(board, state, moves, before, bump)}
        mark={under(board, state)}
        scale={0.7}
        fit={fit}
        over={(at) => (
          <>
            <Beam hall={board} state={state} bump={bump} at={at} />
            {stuck && (
              <SignMark
                sign={{ kind: "no", at: x, z }}
                at={(a, b, c) => at(a, b + y, c)}
              />
            )}
            {/* On the front of the cell, clear of what stands there. */}
            <Hand
              p={
                f.isAloft
                  ? at(x + 0.5, y + 0.6, z + HANG)
                  : at(x + 0.75, y + 0.8, z)
              }
              isBack={i === 0}
            />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const { hall, state } = pictureOf(rule);
  return (
    <IsoPicture
      w={hall.w}
      h={1}
      top={topOf(hall)}
      items={itemsOf(hall, state, rule.dir)}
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

export default function MagnetGuide({ locale, data }: GuideProps) {
  const lessons = useMemo(
    () => lessonsOf(parseHall(data)?.isPulled ?? [true, false]),
    [data],
  );
  const [first] = lessons;
  if (!first) return null;
  if (lessons.length === 1) return lessonOf(first, locale);
  return (
    <GuideTabs
      id="magnetg"
      names={lessons.map(({ name }) => name)}
      locale={locale}
    >
      {(on) => lessonOf(lessons[on] ?? first, locale)}
    </GuideTabs>
  );
}
