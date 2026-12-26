import { useEffect, useMemo, useState } from "preact/hooks";
import { project } from "../../../core/iso.ts";
import { parseYard } from "../../../core/types/bounce-sim.ts";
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
import { leapOf, momentOf, pointAt } from "./flight.ts";
import {
  type Lesson,
  lessonsOf,
  type Rule,
  TURN_BOARD,
  yardOf,
} from "./guide-data";
import { drawnHops, runOf, springsOf } from "./logic.ts";
import { itemsOf, topOf, Way } from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

type Lang = Pick<GuideProps, "locale">;

// The Bounce guide in two tabs, the springs and the bounces: a small board drawn
// as in the game, where the hand lets the ball go twice, first to a miss; below
// it a picture per rule.

/** How long frame `i` has been shown (ms), while `isOn`. */
function useSince(i: number, isOn: boolean): number {
  const [at, setAt] = useState({ i, ms: 0 });
  useEffect(() => {
    if (!isOn) return;
    const from = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      setAt({ i, ms: Math.max(0, now - from) });
      id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [i, isOn]);
  return at.i === i ? at.ms : 0;
}

function Demo({ lesson: { board, frames } }: { lesson: Lesson }) {
  const i = useFrame(frames);
  const f = frames[i];
  const ms = useSince(i, f?.isFlight ?? false);
  // The picture keeps its size from the first step to the last.
  const fit = useMemo(
    () =>
      frames.flatMap(({ setup }) => itemsOf(board, setup)).map((o) => o.box),
    [board, frames],
  );
  if (!f) return null;
  const { setup, tried, tap, isFlight, solved } = f;
  const run = runOf(board, isFlight ? setup : (tried ?? setup));
  const leaps = run.hops.map((hop) => leapOf(board, springsOf(setup), hop));
  const now = isFlight ? momentOf(leaps, ms) : null;
  const leap = now && leaps[now.i];
  const isMiss = Boolean(now?.isOver) && run.end !== "in";
  const hops = now
    ? run.hops.slice(0, now.isOver ? undefined : now.i)
    : drawnHops(tried ? run.hops : [], run);
  const [x, y] = [tap % board.w, Math.floor(tap / board.w)];
  const stop = run.hops.at(-1)?.to ?? 0;
  const row = Math.floor(board.start / board.w);
  return (
    <Stage solved={solved}>
      <IsoPicture
        w={board.w}
        h={board.h}
        top={topOf(board)}
        items={itemsOf(board, setup, {
          ball: solved ? null : now && leap ? pointAt(leap, now.t) : undefined,
        })}
        scale={0.7}
        fit={[
          ...fit,
          // Room for the first leap.
          { x0: 0, x1: 1, y0: row, y1: row + 1, z0: 0, z1: 4 },
        ]}
        over={(at, view) => (
          <>
            <Way
              yard={board}
              setup={setup}
              hops={hops}
              end={
                isFlight && !now?.isOver
                  ? null
                  : tried || isMiss
                    ? run.end
                    : null
              }
              view={view}
            />
            {isMiss && (
              <SignMark
                sign={{ kind: "no", at: stop % board.w, z: 1.4 }}
                at={(a, b, c) => at(a, b + Math.floor(stop / board.w), c)}
              />
            )}
            {/* On the front of the cell, clear of what stands there. */}
            <Hand
              p={at(x + 0.75, y + 0.8, board.ground[tap] ?? 0)}
              isBack={i === 0}
            />
          </>
        )}
      />
    </Stage>
  );
}

function Strip({ rule }: { rule: Rule }) {
  const yard = yardOf(rule);
  const { setup, way, heights, move, no } = rule;
  // Without a ball of its own the picture shows the way from its spring.
  const from = setup[0];
  const own = yard.start < 0 && from ? { ...yard, start: from.cell } : yard;
  const hops = way ? runOf(own, setup).hops.slice(0, way) : [];
  const leaps = hops.map((hop) => leapOf(own, springsOf(setup), hop));
  const items = itemsOf(yard, setup).filter(
    ({ id }) =>
      yard.start >= 0 || (id !== "start" && id !== "ball" && id !== "shade"),
  );
  return (
    <IsoPicture
      w={yard.w}
      h={yard.h}
      top={topOf(yard)}
      items={items}
      scale={yard.w > 3 ? 0.33 : 0.42}
      // Room over the leaps, up to the number on them.
      fit={leaps.map(({ a: [x], b: [to], apex }) => ({
        x0: Math.min(x, to),
        x1: Math.max(x, to),
        y0: 0.5,
        y1: 0.5,
        z0: 0,
        z1: apex + (heights ? 1.1 : 0.4),
      }))}
      over={(at, view) => (
        <>
          <Way yard={own} setup={setup} hops={hops} end={null} view={view} />
          {heights?.map((n, i) => {
            const leap = leaps[i];
            if (!leap) return null;
            const p = project(
              view,
              (leap.a[0] + leap.b[0]) / 2,
              0.5,
              leap.apex,
            );
            return (
              <text key={n} class="bounceg-high" x={p.x} y={p.y - 14}>
                {n}
              </text>
            );
          })}
          {move && (
            <SignMark
              sign={{
                kind: "move",
                from: [move[0] + 0.95, 0.4],
                to: [move[1] + 0.4, 0.4],
              }}
              at={at}
              size={1.25}
            />
          )}
          {no !== undefined && (
            <SignMark
              sign={{ kind: "no", at: no, z: (yard.ground[no] ?? 0) + 0.7 }}
              at={at}
              size={1.25}
            />
          )}
        </>
      )}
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

export default function BounceGuide({ locale, data }: GuideProps) {
  const lessons = useMemo(
    () => lessonsOf((parseYard(data)?.gems.length ?? 1) > 0),
    [data],
  );
  const [first] = lessons;
  if (!first) return null;
  return (
    <GuideTabs
      id="bounceg"
      names={lessons.map(({ name }) => name)}
      locale={locale}
    >
      {(on) => lessonOf(lessons[on] ?? first, locale)}
    </GuideTabs>
  );
}
