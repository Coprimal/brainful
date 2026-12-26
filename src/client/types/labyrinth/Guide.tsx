import type { ComponentChildren } from "preact";
import { useContext, useEffect, useMemo, useState } from "preact/hooks";
import { PathLayer } from "../../board/PathLayer";
import { fitStage } from "../../help/fitStage";
import { prefersStill } from "../../help/script";
import { StepsContext } from "../../help/steps";
import { Glove } from "../../help/TraceDemo";
import { Icon } from "../../ui/Icon";
import type { GuideProps } from "../registry";
import { FRAMES, MAZE, RULES, STEP_MS, TEXT } from "./guide-data";
import { lineTo } from "./logic.ts";
import { Arrow, PAD, Paper, Walls } from "./Shapes.tsx";
import "../../board/board.css";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The labyrinth guide: a small maze drawn with the game's own shapes. The hand
// walks into a dead end, back out of it and on to the exit; then a strip per
// rule.

const LAST = FRAMES.length - 1;

/** The number of the frame to show; loops, and starts over on Replay. */
function useFrame(): number {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const [i, setI] = useState(calm ? LAST : 0);
  useEffect(() => {
    if (!calm) setI(0);
  }, [replay, calm]);
  useEffect(() => {
    if (calm) return;
    const next = i === LAST ? 0 : i + 1;
    const timer = setTimeout(() => setI(next), FRAMES[i]?.ms ?? 0);
    return () => clearTimeout(timer);
  }, [i, replay, calm]);
  return i;
}

function Demo() {
  const i = useFrame();
  const { b } = MAZE;
  const f = FRAMES[i];
  const at = f?.at ?? b.in.cell;
  const cells = useMemo(
    () =>
      lineTo(MAZE, at).map((c): [number, number] => [
        c % b.w,
        Math.floor(c / b.w),
      ]),
    [at, b],
  );
  const [x, y] = cells[cells.length - 1] ?? [0, 0];
  const wide = b.w + 2 * PAD;
  const high = b.h + 2 * PAD;
  return (
    <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
      <div class="lbg" style={{ "--step": `${STEP_MS}ms` }}>
        <svg
          class="bf-grid"
          viewBox={`${-PAD} ${-PAD} ${wide} ${high}`}
          aria-hidden="true"
          focusable="false"
        >
          <Paper b={b} />
          {/* Each round starts with a new line */}
          <PathLayer
            key={i === 0 ? "start" : "line"}
            cells={cells}
            total={11}
          />
          <Walls b={b} />
        </svg>
        <div
          class={i === 0 ? "lbg-hand is-back" : "lbg-hand"}
          style={{
            transform: `translate(${((x + 0.5 + PAD) / wide) * 100}%, ${((y + 0.5 + PAD) / high) * 100}%)`,
          }}
        >
          <span class={f?.down ? "is-down" : ""}>
            <Glove />
          </span>
        </div>
        <span class={f?.solved ? "demo-check is-on" : "demo-check"}>
          <span class="demo-check__badge">
            <Icon name="check" size={22} />
          </span>
        </span>
      </div>
    </div>
  );
}

const Rule = (props: { text: string; children: ComponentChildren }) => (
  <li>
    <svg
      class="lbg-strip"
      viewBox="-.55 -.06 5.1 1.12"
      aria-hidden="true"
      focusable="false"
    >
      {props.children}
    </svg>
    <span>{props.text}</span>
  </li>
);

const Dot = ({ x }: { x: number }) => (
  <circle class="lbg-dot" cx={x} cy={0.5} r={0.2} />
);

export default function LabyrinthGuide({ locale }: GuideProps) {
  return (
    <>
      <div class="demo">
        <Demo />
        <p class="demo-text">{TEXT[locale]}</p>
      </div>
      <ul class="guide-rules">
        <Rule text={RULES.gaps[locale]}>
          <path class="lab-walls" d="M0 0H4M0 1H4" />
          <Arrow x={-0.2} y={0.5} turn={0} />
          <Arrow x={4.2} y={0.5} turn={0} out />
        </Rule>
        <Rule text={RULES.walls[locale]}>
          <path class="lab-walls" d="M0 0H4M0 1H4M3 0V1" />
          <path class="lbg-line" d="M0.5 .5H2.5" />
          <Dot x={2.5} />
        </Rule>
        <Rule text={RULES.back[locale]}>
          <path class="lab-walls" d="M0 0H4V1H0" />
          <path class="lbg-line" d="M0.5 .5H1.5" />
          <path class="lbg-line is-gone" d="M2 .5H3.5" />
          <Dot x={1.5} />
        </Rule>
        <Rule text={RULES.tap[locale]}>
          <path class="lab-walls" d="M0 0H4M0 1H4" />
          <path class="lbg-line is-gone" d="M1 .5H3" />
          <Dot x={0.5} />
          <circle class="lbg-tap" cx={3.5} cy={0.5} r={0.3} />
          <circle class="lbg-tap is-mid" cx={3.5} cy={0.5} r={0.12} />
        </Rule>
      </ul>
    </>
  );
}
