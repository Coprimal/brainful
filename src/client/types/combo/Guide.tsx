import { useMemo } from "preact/hooks";
import { gameOf } from "../../../core/types/combo-sim.ts";
import { IsoPicture } from "../../board/IsoPicture";
import { HANG } from "../../board/parts/magnet";
import { GuideTabs } from "../../help/GuideTabs";
import { Hand, RuleRow, SignMark, Stage, useFrame } from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import {
  type Frame,
  GEMS,
  guideOf,
  type Lesson,
  NEEDED,
  pictureOf,
  type Rule,
  TITLE,
} from "./guide-data";
import { under } from "./logic.ts";
import { Beam, itemsOf, topOf, Ways, WaysBack } from "./Shapes.tsx";
import "./guide.css";

export { keysOf as keys } from "./guide-data";

// The Challenge Rooms guide: a tab for each mechanic of the level, with a small
// board drawn as in the game, where the hand first does what can't be done, and
// a picture per rule; below the tabs the rules for two mechanics that meet.

/** Where the finger is in a cell, over the height of the tap. */
const FINGER: Record<
  Frame["tap"]["on"],
  readonly [x: number, y: number, z: number]
> = {
  front: [0.75, 0.8, 0],
  button: [0.5, 0.5, 0],
  side: [0.5, 1, 0.5],
  air: [0.5, 0.6, HANG],
};

function Demo({ lesson: { hall, frames } }: { lesson: Lesson }) {
  const i = useFrame(frames);
  const f = frames[i];
  // Room for every step, so that the picture keeps its size.
  const fit = useMemo(
    () =>
      frames.flatMap(({ state, dir }) =>
        itemsOf(hall, state, { dir }).map(({ box }) => box),
      ),
    [hall, frames],
  );
  if (!f) return null;
  const { state, dir, bump, came, moves, tap, solved } = f;
  const [x, y, z] = [tap.cell % hall.w, Math.floor(tap.cell / hall.w), tap.z];
  const [dx, dy, dz] = FINGER[tap.on];
  const refused = bump ? { letter: bump, n: i } : null;
  return (
    <Stage solved={solved}>
      <IsoPicture
        w={hall.w}
        h={hall.h}
        top={topOf(hall)}
        items={itemsOf(hall, state, {
          dir,
          moves,
          bump: refused,
          came,
        })}
        mark={under(hall, state)}
        scale={0.7}
        fit={fit}
        over={(at, view) => (
          <>
            {!gameOf(hall).isWon(state) && (
              <Ways
                key={moves}
                hall={hall}
                state={state}
                came={came}
                view={view}
              />
            )}
            <WaysBack hall={hall} state={state} came={came} view={view} />
            <Beam hall={hall} state={state} bump={refused} view={view} />
            {bump && (
              <SignMark
                sign={{ kind: "no", at: x, z }}
                at={(a, b, c) => at(a, b + y, c)}
              />
            )}
            <Hand p={at(x + dx, y + dy, z + dz)} isBack={i === 0} />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const { hall, state } = pictureOf(rule);
  const { signs = [], isEmpty, hasWays } = rule;
  const items = itemsOf(hall, state, { dir: "R", moves: rule.moves ?? "" });
  // The fan that gives the wings need not be in the picture.
  const wings = hall.fans.length ? hall : { ...hall, fans: [-1] };
  return (
    <IsoPicture
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      items={isEmpty ? items.slice(0, -state.walkers.length) : items}
      scale={hall.h > 1 ? 0.35 : hall.w > 3 ? 0.4 : 0.45}
      over={(at, view) => (
        <>
          {hasWays && <Ways hall={wings} state={state} view={view} />}
          <WaysBack hall={hall} state={state} view={view} />
          {signs.map(({ y = 0, ...sign }, i) => (
            <SignMark
              key={i}
              sign={sign}
              at={(a, b, c) => at(a, b + y, c)}
              // A deep board is drawn smaller, its marks are not.
              size={hall.h > 1 && "at" in sign ? 1.8 : 1.25}
            />
          ))}
        </>
      )}
    />
  );
}

function Rules(props: {
  rules: readonly Rule[];
  locale: GuideProps["locale"];
}) {
  return (
    <ul class="guide-rules isog-rules">
      {props.rules.map((rule, i) => (
        <RuleRow
          key={rule.text.en}
          text={rule.text[props.locale]}
          // Alone in the last row, it has the row for itself.
          isWide={i % 2 === 0 && i === props.rules.length - 1}
        >
          <Strip rule={rule} />
        </RuleRow>
      ))}
    </ul>
  );
}

export default function ComboGuide({ locale, data }: GuideProps) {
  const { lessons, together, hasGems } = useMemo(() => guideOf(data), [data]);
  return (
    <>
      <p class="demo-text">
        {NEEDED[locale]}
        {hasGems && ` ${GEMS[locale]}`}
      </p>
      <GuideTabs
        id="combog"
        names={lessons.map(({ name }) => name)}
        locale={locale}
      >
        {(on) => {
          const lesson = lessons[on];
          return (
            lesson && (
              <>
                <div class="demo">
                  {/* A new demo per tab: it starts from the beginning */}
                  <Demo key={lesson.name.en} lesson={lesson} />
                  <p class="demo-text">{lesson.text[locale]}</p>
                </div>
                <Rules rules={lesson.rules} locale={locale} />
              </>
            )
          );
        }}
      </GuideTabs>
      {together.length > 0 && (
        <section class="combog-together">
          <h3>{TITLE[locale]}</h3>
          <Rules rules={together} locale={locale} />
        </section>
      )}
    </>
  );
}
