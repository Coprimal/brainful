import { useMemo } from "preact/hooks";
import {
  type Stage as Board,
  MIN_WALKERS,
  parseStage,
  type State,
} from "../../../core/types/twins-sim.ts";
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
import { LESSONS, type Lesson, pictureOf, type Rule, TURN } from "./guide-data";
import { heldBack } from "./logic.ts";
import { itemsOf, topOf, under } from "./Shapes.tsx";

export { KEYS as keys } from "./guide-data";

type Lang = Pick<GuideProps, "locale">;

/** How high the cell is, with those who stand on it. */
const heightAt = ({ ground }: Board, { walkers }: State, cell: number) =>
  (ground[cell] ?? 0) + walkers.filter((o) => o.cell === cell).length;

// The Twins guide: a small board drawn as in the game. The hand first taps
// where nobody can go, then plays to the end; below it a picture per rule. How
// three get on top of each other is a tab of its own, where there are three.

function Demo({ lesson: { board, frames } }: { lesson: Lesson }) {
  const i = useFrame(frames);
  // The picture keeps its size from the first step to the last.
  const fit = useMemo(
    () =>
      frames.flatMap(({ state, dir }) =>
        itemsOf(board, state, dir).map(({ box }) => box),
      ),
    [board, frames],
  );
  const f = frames[i];
  if (!f) return null;
  const { state, dir, tap, isStuck } = f;
  const [x, y] = [tap % board.w, Math.floor(tap / board.w)];
  const z = board.ground[tap] ?? 0;
  const who = isStuck
    ? state.walkers.map(() => true)
    : heldBack(board, frames[i - 1]?.state ?? null, f.moves);
  return (
    <Stage solved={f.solved}>
      <IsoPicture
        w={board.w}
        h={board.h}
        top={topOf(board)}
        items={itemsOf(board, state, dir, i > 0 ? { who, n: i } : null)}
        mark={under(state)}
        scale={0.7}
        fit={fit}
        over={(at) => (
          <>
            {isStuck && (
              <SignMark
                sign={{ kind: "no", at: x, z: heightAt(board, state, tap) }}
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
  const stage = pictureOf(rule);
  return (
    <IsoPicture
      w={stage.w}
      h={stage.h}
      top={topOf(stage)}
      items={itemsOf(stage, rule, "R")}
      scale={0.47}
      over={(at) =>
        rule.signs.map((sign, i) => (
          <SignMark key={i} sign={sign} at={at} size={1.25} />
        ))
      }
    />
  );
}

function Rules({ rules, locale }: Pick<Lesson, "rules"> & Lang) {
  return (
    <ul class="guide-rules isog-rules">
      {rules.map((rule) => (
        <RuleRow key={rule.text.en} text={rule.text[locale]}>
          <Strip rule={rule} />
        </RuleRow>
      ))}
      <RuleRow text={TURN[locale]} isWide={rules.length % 2 === 0}>
        <TurnSigns />
      </RuleRow>
    </ul>
  );
}

const lessonOf = (lesson: Lesson, locale: Lang["locale"]) => (
  <>
    <div class="demo">
      {/* A new demo per tab: it starts from the beginning */}
      <Demo key={lesson.name.en} lesson={lesson} />
      <p class="demo-text">{lesson.text[locale]}</p>
    </div>
    <Rules rules={lesson.rules} locale={locale} />
  </>
);

export default function TwinsGuide({ locale, data }: GuideProps) {
  const [basics, tower] = LESSONS;
  if (!basics || !tower) return null;
  if (parseStage(data)?.starts.length === MIN_WALKERS)
    return lessonOf(basics, locale);
  return (
    <GuideTabs
      id="twinsg"
      names={LESSONS.map(({ name }) => name)}
      locale={locale}
    >
      {(on) => lessonOf(on === 0 ? basics : tower, locale)}
    </GuideTabs>
  );
}
