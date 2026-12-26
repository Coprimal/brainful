import type { ComponentChildren } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import type { Point } from "../../core/iso.ts";
import type { At } from "../board/IsoPicture";
import { Icon } from "../ui/Icon";
import { fitStage } from "./fitStage";
import { prefersStill, type Sign } from "./script";
import { StepsContext } from "./steps";
import { Glove } from "./TraceDemo";
import "./iso-demo.css";

// What the guides of the 3D types share: the frames of a demo, the hand on it,
// and the rows of rules with a small picture each.

/** The number of the frame to show; loops, and starts over on Replay. */
export function useFrame(frames: readonly { ms: number }[]): number {
  const last = frames.length - 1;
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const [i, setI] = useState(calm ? last : 0);
  useEffect(() => {
    if (!calm) setI(0);
  }, [replay, calm]);
  useEffect(() => {
    if (calm) return;
    const next = i === last ? 0 : i + 1;
    const timer = setTimeout(() => setI(next), frames[i]?.ms ?? 0);
    return () => clearTimeout(timer);
  }, [i, replay, calm, frames, last]);
  return i;
}

/**
 * The hand, its finger at `p`; `isBack`: it jumps there for a new round;
 * `isHeld`: it stays down, and a ring closes round the finger.
 */
export const Hand = ({
  p,
  isBack,
  isHeld,
}: {
  p: Point;
  isBack: boolean;
  isHeld?: boolean;
}) => (
  <g
    class={isBack ? "isog-hand is-back" : "isog-hand"}
    style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
  >
    {isHeld && (
      <g class="isog-hold">
        <circle r={15} />
        <circle r={15} pathLength={1} />
      </g>
    )}
    <foreignObject x={-11} y={-2} width={24} height={30}>
      <Glove />
    </foreignObject>
  </g>
);

/** The hand on something that is no picture; `x`, `y`: its fingertip (px). */
export const Finger = (props: { x: number; y: number; isDown?: boolean }) => (
  <span
    class="isog-finger"
    style={{ transform: `translate(${props.x}px, ${props.y}px)` }}
  >
    <span class={props.isDown ? "is-down" : ""}>
      <Glove />
    </span>
  </span>
);

/** The numbers of the questions, as above a board of several. */
export const Marks = () => (
  <span class="isog-marks">
    {[1, 2, 3].map((n) => (
      <i key={n} class={n === 2 ? "is-at" : undefined}>
        {n}
      </i>
    ))}
  </span>
);

/** The stage of a demo, with the check that ends it. */
export const Stage = (props: {
  solved?: boolean;
  children: ComponentChildren;
}) => (
  <div class="demo-stage" ref={fitStage} aria-hidden="true" inert>
    <div class="isog">
      {props.children}
      <span class={props.solved ? "demo-check is-on" : "demo-check"}>
        <span class="demo-check__badge">
          <Icon name="check" size={22} />
        </span>
      </span>
    </div>
  </div>
);

/** A rule and its picture; `isWide`: it has the row for itself. */
export const RuleRow = (props: {
  text: string;
  isWide?: boolean;
  children: ComponentChildren;
}) => (
  <li class={props.isWide ? "isog-wide" : undefined}>
    <span class="isog-strip" aria-hidden="true">
      {props.children}
    </span>
    <span>{props.text}</span>
  </li>
);

/** The two turn buttons, as a rule's picture. */
export const TurnSigns = () => (
  <>
    <span class="isog-turn">
      <Icon name="turnLeft" size={18} />
    </span>
    <span class="isog-turn">
      <Icon name="turnRight" size={18} />
    </span>
  </>
);

/** How high the way of a walker bends over its two ends: a share of its length, at least so many px. */
const BEND = 0.5;
const MIN_BEND = 16;

/**
 * An arrow between two points of a picture; `isHop`: bent like a leap, for the
 * way a walker goes; `size`: of its head.
 */
export function Arrow({
  a,
  b,
  isHop,
  size = 1,
}: {
  a: Point;
  b: Point;
  isHop?: boolean;
  size?: number;
}) {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  // A bend reaches half as high as its control point.
  const c = isHop
    ? {
        x: a.x + (b.x - a.x) * 0.55,
        y: Math.min(a.y, b.y) - Math.max(MIN_BEND, far * BEND),
      }
    : a;
  const turn = (Math.atan2(b.y - c.y, b.x - c.x) * 180) / Math.PI;
  const way = `M${a.x} ${a.y}Q${c.x} ${c.y} ${b.x} ${b.y}`;
  const head = `translate(${b.x} ${b.y}) rotate(${turn}) scale(${size})`;
  return (
    <g class="isog-go">
      {["is-edge", "is-line"].map((name) => (
        <g key={name} class={name}>
          <path d={way} />
          <path d="M-8 -7L0 0L-8 7" transform={head} />
        </g>
      ))}
    </g>
  );
}

/** A sign or an arrow on a row of cells. `size`: larger on the small pictures of the rules, to stay readable. */
export function SignMark(props: { sign: Sign; at: At; size?: number }) {
  const { sign, at, size = 1 } = props;
  if ("from" in sign) {
    return (
      <Arrow
        isHop={sign.kind === "go"}
        a={at(sign.from[0], 0.5, sign.from[1])}
        b={at(sign.to[0], 0.5, sign.to[1])}
        size={size}
      />
    );
  }
  const p = at(sign.at + 0.5, 0.5, sign.z);
  return (
    <g
      class={`isog-${sign.kind}`}
      transform={`translate(${p.x} ${p.y}) scale(${size})`}
    >
      <circle r={12} />
      <path
        d={
          sign.kind === "yes"
            ? "M-5 .5L-1.500 4L5.500 -4"
            : "M-4 -4L4 4M4 -4L-4 4"
        }
      />
    </g>
  );
}
