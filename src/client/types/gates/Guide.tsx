import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import type { Maze } from "../../../core/types/maze-sim.ts";
import { Grid } from "../../board/Grid";
import { KeyToken, Pieces, Walker } from "../../board/MazePieces";
import { target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { GuideTabs } from "../../help/GuideTabs";
import { Stage, useFrame } from "../../help/IsoDemo";
import type { GuideProps } from "../registry";
import {
  CLOCK_TEXT,
  DEMOS,
  GATE_NAME,
  GLASS_LANE,
  GLASS_SAYS,
  GLASS_SHOTS,
  gateRulesOf,
  gateSay,
  glassRulesOf,
  IDEAS,
  kindsOf,
  LANE,
  LANE_SHOTS,
  type Parts,
  partsOf,
  type Rule,
  type Shot,
  sampleGate,
  TABS,
} from "./guide-data";
import type { Gate } from "./logic.ts";
import {
  Clock,
  ClockMarks,
  ClockPieces,
  Face,
  GateMarks,
  GateTile,
  GlassMark,
  GlassTile,
} from "./Shapes.tsx";
import "./guide.css";

export { HELP_KEYS as keys } from "../../board/maze.ts";

// The Timed Gates guide, in tabs: the task with a small board, where the walker
// first comes too late to a gate; the gates; the hourglass. Its pictures are
// the game's own drawings.

type Lang = Pick<GuideProps, "t">;

/** A gate's name is never broken over two lines at its dash. */
const whole = (text = "") => text.replaceAll("–", "\u2060–\u2060");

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
    <div class={n === 0 ? "gtg-scene is-back" : "gtg-scene"}>
      <div style={{ width: `${Math.round((w + 0.1) * cell)}px` }}>
        <Grid w={w} h={h} cellMax={cell}>
          <WallBlocks board={maze} />
          <Pieces maze={maze} held={state.held} bump={bump} solved={isSolved} />
          <ClockPieces
            maze={maze}
            clock={state.clock}
            turned={{ i: state.at, n }}
            bump={bump}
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
  <svg class="gtg-cell" viewBox="0 0 1 1" aria-hidden="true" focusable="false">
    <rect class="gtg-floor" x={0.01} y={0.01} width={0.98} height={0.98} />
    <g class="gates-pieces gates-marks">{props.children}</g>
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

const Rules = ({ rules, t }: Lang & { rules: readonly Rule[] }) => (
  <ul class="guide-rules">
    {rules.map(({ text, clock, glass, gates }) => (
      <li key={text.en}>
        <span class="gtg-strip" aria-hidden="true">
          {clock !== undefined && <Clock n={clock} />}
          {glass !== undefined && <GlassCell n={glass} />}
          {gates.map((gate) => (
            <GateCell key={gate.label} gate={gate} />
          ))}
        </span>
        <span>{whole(t(text))}</span>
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

function Task({ t, parts }: Lang & { parts: Parts }) {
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
      <ul class="gtg-ideas">
        {IDEAS.filter(({ id }) => has[id]).map(({ id, name, text }) => (
          <li key={id}>
            <svg viewBox="0 0 1 1" aria-hidden="true" focusable="false">
              <g class="gates-pieces">{ICONS[id]}</g>
            </svg>
            <strong>{t(name)}</strong>
            <span>{t(text)}</span>
          </li>
        ))}
      </ul>
      <div class="demo">
        <Stage solved={shot?.isSolved}>
          {shot && <Scene maze={demo.maze} shot={shot} n={n} cell={32} />}
        </Stage>
        <p class="demo-text">{t(CLOCK_TEXT)}</p>
      </div>
    </>
  );
}

/** One clock and a gate of each kind, while the walker takes step after step. */
function Gates({ t, parts }: Lang & { parts: Parts }) {
  const n = useFrame(LANE_SHOTS);
  const { at, clock } = (LANE_SHOTS[n] as Shot).state;
  const kinds = kindsOf(parts);
  const say = gateSay(kinds, clock);
  return (
    <>
      <div class="gtg-show">
        <div class="gtg-row" aria-hidden="true" inert>
          <figure>
            <figcaption>{t(IDEAS[1]?.name)}</figcaption>
            <Clock n={clock} />
          </figure>
          {kinds.map((kind) => {
            const gate = sampleGate(kind, clock);
            return (
              <figure key={kind}>
                <figcaption>{t(GATE_NAME, { label: gate.label })}</figcaption>
                <GateCell gate={gate} />
              </figure>
            );
          })}
        </div>
        <div
          class={n === 0 ? "gtg-lane is-back" : "gtg-lane"}
          aria-hidden="true"
          inert
        >
          <Grid w={LANE.w} h={LANE.h} cellMax={26}>
            <Walker w={LANE.w} at={at} />
          </Grid>
        </div>
        <p>{whole(say && t(say))}</p>
      </div>
      <Rules rules={gateRulesOf(parts)} t={t} />
    </>
  );
}

function Hourglass({ t, parts }: Lang & { parts: Parts }) {
  const n = useFrame(GLASS_SHOTS);
  const say = GLASS_SAYS[Math.min(n, GLASS_SAYS.length - 1)];
  return (
    <>
      <div class="gtg-show">
        <div aria-hidden="true" inert>
          <Scene
            maze={GLASS_LANE}
            shot={GLASS_SHOTS[n] as Shot}
            n={n}
            cell={42}
          />
        </div>
        <p>{whole(say && t(say))}</p>
      </div>
      <Rules rules={glassRulesOf(parts)} t={t} />
    </>
  );
}

export default function GatesGuide({ t, data }: GuideProps) {
  const parts = useMemo(() => partsOf(data), [data]);
  const props = { t, parts };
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
    <GuideTabs id="gates" names={tabs.map(({ name }) => name)} t={t}>
      {(on) => tabs[on]?.tab}
    </GuideTabs>
  );
}
