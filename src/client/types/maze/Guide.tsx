import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";
import { Grid } from "../../board/Grid";
import { target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { GuideTabs } from "../../help/GuideTabs";
import { Stage, useFrame } from "../../help/IsoDemo";
import { prefersStill } from "../../help/script";
import { TraceDemo } from "../../help/TraceDemo";
import type { GuideProps } from "../registry";
import {
  CLOCK_TEXT,
  DEMOS,
  GLASS_LANE,
  GLASS_SAYS,
  GLASS_SHOTS,
  gateName,
  gateRulesOf,
  gateSay,
  glassRulesOf,
  IDEAS,
  KEY_AT,
  kindsOf,
  LANE,
  LANE_SHOTS,
  MAZE,
  PATH,
  type Parts,
  partsOf,
  type Rule,
  type Shot,
  sampleGate,
  TABS,
  TEXT,
} from "./guide-data";
import type { Gate, Maze } from "./logic.ts";
import {
  Clock,
  ClockMarks,
  Face,
  GateMarks,
  GateTile,
  GlassMark,
  GlassTile,
  KeyToken,
  Pieces,
  Walker,
} from "./Shapes.tsx";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "maze" guide: a made-up 5 x 3 maze drawn with the game's own Grid,
// walls, key and door. The hand traces the walk built and checked by the
// core rule (guide-data.ts): over the key, then through its door to the
// exit. Once the hand passes the key, the key fades and its door opens, as
// on the real board; both reset when the loop restarts. Reduced motion
// shows the solved still: key held, door open.
// A level with a clock has a guide of its own, in tabs: the task with a small
// board, where the walker first comes too late to a gate; the gates; the
// hourglass. Its pictures are the game's own drawings.

type Lang = Pick<GuideProps, "locale">;

/** A gate's name is never broken over two lines at its dash. */
const whole = (text = "") => text.replaceAll("–", "\u2060–\u2060");

export default function MazeGuide({ locale, data }: GuideProps) {
  const parts = useMemo(() => partsOf(data), [data]);
  return parts ? (
    <ClockGuide locale={locale} parts={parts} />
  ) : (
    <KeyGuide locale={locale} />
  );
}

function KeyGuide({ locale }: Lang) {
  // Starts solved under reduced motion, so the still never fades in.
  const [n, setN] = useState(() => (prefersStill() ? PATH.length : 0));
  const cell = PATH[KEY_AT] ?? [0, 0];
  const key = MAZE.key[cell[1] * MAZE.w + cell[0]] ?? 0;
  const held = n > KEY_AT ? 1 << key : 0;
  return (
    <TraceDemo locale={locale} text={TEXT} cells={PATH} onReach={setN}>
      {(layer) => (
        <div class="mzg">
          <Grid w={MAZE.w} h={MAZE.h}>
            <WallBlocks board={MAZE} />
            <Pieces maze={MAZE} held={held} />
            {layer}
          </Grid>
        </div>
      )}
    </TraceDemo>
  );
}

/** The board at shot `n` of its animation, `cell` px a cell, and its clock. */
function Scene(props: { maze: Maze; shot: Shot; n: number; cell: number }) {
  const { maze, shot, n, cell } = props;
  const { state, refused, isSolved } = shot;
  const { w, h } = maze;
  const bump = refused && {
    i: target(w, h, state.at, refused),
    dir: refused,
    n,
  };
  return (
    <div class={n === 0 ? "mzc-scene is-back" : "mzc-scene"}>
      <div style={{ width: `${Math.round((w + 0.1) * cell)}px` }}>
        <Grid w={w} h={h} cellMax={cell}>
          <WallBlocks board={maze} />
          <Pieces
            maze={maze}
            held={state.held}
            clock={state.clock}
            turned={{ i: state.at, n }}
            shake={bump}
            solved={isSolved}
          />
          <Walker w={w} at={state.at} bump={bump} />
          <ClockMarks maze={maze} clock={state.clock} />
        </Grid>
      </div>
      <Clock n={state.clock} />
    </div>
  );
}

/** One piece on a cell of the board. */
const Cell = (props: { children: ComponentChildren }) => (
  <svg class="mzc-cell" viewBox="0 0 1 1" aria-hidden="true" focusable="false">
    <rect class="mzc-floor" x={0.01} y={0.01} width={0.98} height={0.98} />
    <g class="maze-pieces maze-marks">{props.children}</g>
  </svg>
);

const GateCell = ({ gate }: { gate: Gate }) => (
  <Cell>
    <GateTile isOpen={gate.isOpen} />
    <GateMarks gate={gate} />
  </Cell>
);

const GlassCell = ({ n }: { n: number }) => (
  <Cell>
    <GlassTile />
    <GlassMark n={n} />
  </Cell>
);

const Rules = ({ rules, locale }: Lang & { rules: readonly Rule[] }) => (
  <ul class="guide-rules">
    {rules.map(({ text, clock, glass, gates }) => (
      <li key={text.en}>
        <span class="mzc-strip" aria-hidden="true">
          {clock !== undefined && <Clock n={clock} />}
          {glass !== undefined && <GlassCell n={glass} />}
          {gates.map((gate) => (
            <GateCell key={gate.label} gate={gate} />
          ))}
        </span>
        <span>{whole(text[locale])}</span>
      </li>
    ))}
  </ul>
);

const ICONS: Record<(typeof IDEAS)[number]["id"], ComponentChildren> = {
  you: (
    <g transform="translate(0.5 0.5) scale(1.15)">
      <circle class="maze-walker__halo" r={0.42} />
      <circle class="maze-walker__dot" r={0.28} />
    </g>
  ),
  clock: <Face cx={0.5} cy={0.5} r={0.47} n={3} />,
  gate: <GateTile isOpen={false} />,
  glass: (
    <g transform="translate(0.27 0)">
      <GlassTile />
    </g>
  ),
  key: <KeyToken k={0} />,
};

function Task({ locale, parts }: Lang & { parts: Parts }) {
  const demo = DEMOS[parts.keys ? 1 : 0];
  const n = useFrame(demo.shots);
  const shot = demo.shots[n];
  const has = {
    you: true,
    clock: true,
    gate: parts.until || parts.from,
    glass: parts.set,
    key: parts.keys,
  };
  return (
    <>
      <ul class="mzc-ideas">
        {IDEAS.filter(({ id }) => has[id]).map(({ id, name, text }) => (
          <li key={id}>
            <svg viewBox="0 0 1 1" aria-hidden="true" focusable="false">
              <g class="maze-pieces">{ICONS[id]}</g>
            </svg>
            <strong>{name[locale]}</strong>
            <span>{text[locale]}</span>
          </li>
        ))}
      </ul>
      <div class="demo">
        <Stage solved={shot?.isSolved}>
          {shot && <Scene maze={demo.maze} shot={shot} n={n} cell={32} />}
        </Stage>
        <p class="demo-text">{CLOCK_TEXT[locale]}</p>
      </div>
    </>
  );
}

/** One clock and a gate of each kind, while the walker takes step after step. */
function Gates({ locale, parts }: Lang & { parts: Parts }) {
  const n = useFrame(LANE_SHOTS);
  const { at, clock } = (LANE_SHOTS[n] as Shot).state;
  const kinds = kindsOf(parts);
  return (
    <>
      <div class="mzc-show">
        <div class="mzc-row" aria-hidden="true" inert>
          <figure>
            <figcaption>{IDEAS[1]?.name[locale]}</figcaption>
            <Clock n={clock} />
          </figure>
          {kinds.map((kind) => {
            const gate = sampleGate(kind, clock);
            return (
              <figure key={kind}>
                <figcaption>{gateName(gate)[locale]}</figcaption>
                <GateCell gate={gate} />
              </figure>
            );
          })}
        </div>
        <div
          class={n === 0 ? "mzc-lane is-back" : "mzc-lane"}
          aria-hidden="true"
          inert
        >
          <Grid w={LANE.w} h={LANE.h} cellMax={26}>
            <Walker w={LANE.w} at={at} />
          </Grid>
        </div>
        <p>{whole(gateSay(kinds, clock)?.[locale])}</p>
      </div>
      <Rules rules={gateRulesOf(parts)} locale={locale} />
    </>
  );
}

function Hourglass({ locale, parts }: Lang & { parts: Parts }) {
  const n = useFrame(GLASS_SHOTS);
  return (
    <>
      <div class="mzc-show">
        <div aria-hidden="true" inert>
          <Scene
            maze={GLASS_LANE}
            shot={GLASS_SHOTS[n] as Shot}
            n={n}
            cell={42}
          />
        </div>
        <p>{whole(GLASS_SAYS[Math.min(n, GLASS_SAYS.length - 1)]?.[locale])}</p>
      </div>
      <Rules rules={glassRulesOf(parts)} locale={locale} />
    </>
  );
}

function ClockGuide(props: Lang & { parts: Parts }) {
  const { parts, locale } = props;
  const tabs = [
    { name: TABS.task, tab: <Task key="task" {...props} /> },
    ...(parts.until || parts.from
      ? [{ name: TABS.gates, tab: <Gates key="gates" {...props} /> }]
      : []),
    ...(parts.set
      ? [{ name: TABS.glass, tab: <Hourglass key="glass" {...props} /> }]
      : []),
  ];
  return (
    <GuideTabs id="mzc" names={tabs.map(({ name }) => name)} locale={locale}>
      {(on) => tabs[on]?.tab}
    </GuideTabs>
  );
}
