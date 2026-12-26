import { useMemo } from "preact/hooks";
import { heightOf, nowOf, parseCliff } from "../../../core/types/wind-sim.ts";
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
import { itemsOf, topOf, under, Ways } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

// The Glide guide: a small board drawn as in the game, where the hand first taps
// a block that is too high and then lets the fan lift the walker; below it a
// picture per rule. Fans that stand still have a tab of their own.

function Demo({ lesson: { board, frames } }: { lesson: Lesson }) {
  const i = useFrame(frames);
  const f = frames[i];
  // Room for every step, so that the picture keeps its size.
  const fit = useMemo(
    () =>
      frames.flatMap(({ state, dir }) =>
        itemsOf(board, state, { dir }).map(({ box }) => box),
      ),
    [board, frames],
  );
  if (!f) return null;
  const { state, dir, stuck, from, moves, solved } = f;
  const [x, y] = [f.at % board.w, Math.floor(f.at / board.w)];
  const z = board.ground[f.at] ?? 0;
  return (
    <Stage solved={solved}>
      <IsoPicture
        w={board.w}
        h={board.h}
        top={topOf(board)}
        items={itemsOf(board, state, {
          dir,
          bump: stuck ? { dir: stuck, n: i } : null,
          came: from
            ? { cliff: nowOf(board, from), from: from.at, dir, gem: false }
            : null,
        })}
        mark={under(state)}
        scale={0.7}
        fit={fit}
        over={(at, view) => (
          <>
            {!solved && (
              <Ways
                key={moves}
                cliff={nowOf(board, state)}
                at={state.at}
                view={view}
                wait={from ? 300 : 0}
              />
            )}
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
  const { cliff, state } = pictureOf(rule);
  return (
    <IsoPicture
      w={cliff.w}
      h={cliff.h}
      top={Math.max(topOf(cliff), heightOf(cliff, state.at) + 1.45)}
      items={itemsOf(cliff, state, { dir: "R" })}
      scale={cliff.w > 3 ? 0.38 : 0.44}
      over={(at, view) => (
        <>
          {rule.hasWays && <Ways cliff={cliff} at={state.at} view={view} />}
          {rule.signs.map((sign, i) => (
            <SignMark key={i} sign={sign} at={at} size={1.25} />
          ))}
        </>
      )}
    />
  );
}

const lessonOf = (lesson: Lesson, locale: GuideProps["locale"]) => (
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

export default function WindGuide({ locale, data }: GuideProps) {
  const lessons = useMemo(
    () => lessonsOf((parseCliff(data)?.still.length ?? 1) > 0),
    [data],
  );
  const [first] = lessons;
  if (!first) return null;
  if (lessons.length === 1) return lessonOf(first, locale);
  return (
    <GuideTabs
      id="windg"
      names={lessons.map(({ name }) => name)}
      locale={locale}
    >
      {(on) => lessonOf(lessons[on] ?? first, locale)}
    </GuideTabs>
  );
}
