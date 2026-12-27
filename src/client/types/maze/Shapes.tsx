import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Maze } from "../../../core/types/maze-sim.ts";
import { DELTA, type Dir } from "../../board/steps";
import { prefersStill } from "../../help/script";
import { type Gate, gateAt } from "./logic.ts";
import "./shapes.css";

// The maze board's drawings, shared by the view and the guide, in cell
// units (a cell spans 0..1): the start ring, the
// exit flag, the keys and their doors. Each key colour has its own shape
// too (a: circle, b: square, c: triangle, d: diamond), drawn on the key's
// bow and on its door, so a key and its door match without the colour.
// A picked key fades out; an open door fades from a solid tile to a dashed
// outline. Both stay mounted so the change is a transition.
// With a clock there are gates (a wooden frame, metal bars in it while shut)
// and hourglasses. Their numbers are drawn apart (ClockMarks), over the path
// and the walker.

/** Key colour `k`'s shape, centred on (cx, cy), `r` from centre to tip. */
export function KeyMark({
  k,
  cx,
  cy,
  r,
  class: cls,
}: {
  k: number;
  cx: number;
  cy: number;
  r: number;
  class?: string;
}) {
  if (k === 1) {
    const s = r * 0.84;
    return (
      <rect
        class={cls}
        x={cx - s}
        y={cy - s}
        width={2 * s}
        height={2 * s}
        rx={s * 0.22}
      />
    );
  }
  if (k === 2) {
    const p = [
      [cx, cy - r],
      [cx + r * 0.98, cy + r * 0.72],
      [cx - r * 0.98, cy + r * 0.72],
    ];
    return <polygon class={cls} points={p.map((q) => q.join(",")).join(" ")} />;
  }
  if (k === 3) {
    const p = [
      [cx, cy - r],
      [cx + r, cy],
      [cx, cy + r],
      [cx - r, cy],
    ];
    return <polygon class={cls} points={p.map((q) => q.join(",")).join(" ")} />;
  }
  return <circle class={cls} cx={cx} cy={cy} r={r * 0.86} />;
}

/** Key colour `k`'s class: sets --maze-key for everything inside. */
export const keyClass = (k: number) => `maze-k${k}`;

/** A key in one cell: a soft token, its shape as the bow, a short shaft. */
export function KeyToken({ k }: { k: number }) {
  return (
    <g class={`maze-key ${keyClass(k)}`}>
      <circle class="maze-key__token" cx={0.5} cy={0.5} r={0.4} />
      <path
        class="maze-key__shaft"
        d="M0.52 0.5H0.84M0.76 0.5V0.64M0.84 0.5V0.61"
      />
      <KeyMark class="maze-key__bow" k={k} cx={0.35} cy={0.5} r={0.21} />
    </g>
  );
}

/** A door of key colour `k`: a solid tile while shut, a dashed outline once
 * its key is held. */
export function DoorTile({ k, open }: { k: number; open: boolean }) {
  return (
    <g class={`maze-door ${keyClass(k)}${open ? " is-open" : ""}`}>
      <g class="maze-door__open">
        <rect
          class="maze-door__dash"
          x={0.12}
          y={0.12}
          width={0.76}
          height={0.76}
          rx={0.14}
        />
        <KeyMark class="maze-door__ghost" k={k} cx={0.5} cy={0.5} r={0.2} />
      </g>
      <g class="maze-door__shut">
        <rect
          class="maze-door__tile"
          x={0.1}
          y={0.1}
          width={0.8}
          height={0.8}
          rx={0.14}
        />
        <KeyMark class="maze-door__mark" k={k} cx={0.5} cy={0.5} r={0.23} />
      </g>
    </g>
  );
}

/** The start: a small ring. */
export function StartRing() {
  return <circle class="maze-start" cx={0.5} cy={0.5} r={0.2} />;
}

/** The exit: a flag on a soft disc. */
export function ExitFlag({ solved }: { solved?: boolean }) {
  return (
    <g class={solved ? "maze-exit is-solved" : "maze-exit"}>
      <circle class="maze-exit__disc" cx={0.5} cy={0.5} r={0.38} />
      <path class="maze-exit__pole" d="M0.4 0.25V0.77" />
      <path class="maze-exit__flag" d="M0.42 0.25L0.71 0.37L0.42 0.49Z" />
    </g>
  );
}

/** How tall the digits are, as a share of the font size. */
const CAP = 0.74;

/** A number or a gate's label, its middle on (x, y). */
const Num = (props: { x: number; y: number; size: number; text: string }) => (
  <text
    class="maze-num"
    x={props.x}
    y={props.y + (CAP / 2) * props.size}
    font-size={props.size}
  >
    {props.text}
  </text>
);

/** The round face of the clock, also on an hourglass: `n` is what it shows. */
export function Face(props: { cx: number; cy: number; r: number; n: number }) {
  const { cx, cy, r, n } = props;
  return (
    <g class="maze-face">
      <circle class="maze-face__ring" cx={cx} cy={cy} r={r * 0.93} />
      <circle
        class="maze-face__marks"
        cx={cx}
        cy={cy}
        r={r * 0.8}
        pathLength={r > 0.4 ? 12 : 4}
      />
      <Num x={cx} y={cy} size={r * (n > 99 ? 0.8 : 1.15)} text={String(n)} />
    </g>
  );
}

/** What the clock shows on its way to `n`: it runs there when that is far. */
function useRun(n: number): number {
  const [shown, setShown] = useState(n);
  const isNear = Math.abs(n - shown) <= 1 || prefersStill();
  useEffect(() => {
    if (isNear) return setShown(n);
    // Slower toward the end.
    const by = Math.ceil(Math.abs(n - shown) / 4) * Math.sign(n - shown);
    const timer = setTimeout(() => setShown(shown + by), 30);
    return () => clearTimeout(timer);
  }, [n, shown, isNear]);
  return isNear ? n : shown;
}

/** The clock beside a board. */
export function Clock({ n }: { n: number }) {
  return (
    <svg
      class="maze-clock"
      viewBox="0 0 1 1"
      aria-hidden="true"
      focusable="false"
    >
      <Face cx={0.5} cy={0.5} r={0.49} n={useRun(n)} />
    </svg>
  );
}

/** A gate without its numbers: bars fill it while it is shut. */
export function GateTile({ isOpen }: { isOpen: boolean }) {
  return (
    <g class={isOpen ? "maze-gate is-open" : "maze-gate"}>
      <g class="maze-gate__bars">
        <rect x={0.08} y={0.08} width={0.84} height={0.84} />
        <path d="M0.24 0.08V0.92M0.41 0.08V0.92M0.59 0.08V0.92M0.76 0.08V0.92M0.08 0.3H0.92M0.08 0.56H0.92" />
      </g>
      <rect
        class="maze-gate__frame"
        x={0.07}
        y={0.07}
        width={0.86}
        height={0.86}
        rx={0.1}
      />
    </g>
  );
}

/** On a gate: when it is open, and in the corner the steps until it changes. */
export function GateMarks({ gate }: { gate: Gate }) {
  const { label, left } = gate;
  const w = Math.min(0.96, 0.12 + 0.23 * label.length);
  const badge = (left ?? 0) > 9 ? 0.56 : 0.38;
  return (
    <g class="maze-gate-marks">
      <rect
        class="maze-gate__plate"
        x={0.5 - w / 2}
        y={0.63}
        width={w}
        height={0.35}
        rx={0.07}
      />
      <Num x={0.5} y={0.805} size={0.33} text={label} />
      {left !== null && (
        <g class="maze-gate__left">
          <rect
            x={0.99 - badge}
            y={0.01}
            width={badge}
            height={0.38}
            rx={0.19}
          />
          <Num x={0.99 - badge / 2} y={0.2} size={0.31} text={String(left)} />
        </g>
      )}
    </g>
  );
}

/** An hourglass without its number, at the left of its cell. */
export function Glass() {
  return (
    <g class="maze-glass">
      <path
        class="maze-glass__bulbs"
        d="M-0.14 -0.29C-0.14 -0.1 -0.03 -0.08 -0.03 0S-0.14 0.1 -0.14 0.29H0.14C0.14 0.1 0.03 0.08 0.03 0S0.14 -0.1 0.14 -0.29Z"
      />
      <path
        class="maze-glass__sand"
        d="M-0.09 -0.14H0.09L0 -0.02ZM-0.12 0.27C-0.1 0.1 0.1 0.1 0.12 0.27Z"
      />
      <path class="maze-glass__caps" d="M-0.18 -0.31H0.18M-0.18 0.31H0.18" />
    </g>
  );
}

/** Where an hourglass and the number on it stand in their cell. */
const GLASS_X = 0.24;
const GLASS_FACE = { cx: 0.7, cy: 0.5, r: 0.28 };

/** The number an hourglass sets, on the clock's own face. */
export const GlassMark = ({ n }: { n: number }) => (
  <Face {...GLASS_FACE} n={n} />
);

/** An hourglass in its cell; turned over anew for each `turn`, 0 for none. */
export const GlassTile = ({ turn = 0 }: { turn?: number }) => (
  <g transform={`translate(${GLASS_X} 0.5)`}>
    <g key={turn} class={turn > 0 ? "maze-turn is-on" : "maze-turn"}>
      <Glass />
    </g>
  </g>
);

/** The numbers of the clock's pieces, over all else on the board. */
export function ClockMarks({ maze, clock }: { maze: Maze; clock: number }) {
  return (
    <g class="maze-marks">
      {maze.set.map((n, i) => {
        const gate = gateAt(maze, i, clock);
        if (!gate && n < 0) return null;
        return (
          <g key={i} transform={at(maze, i)}>
            {gate ? <GateMarks gate={gate} /> : <GlassMark n={n} />}
          </g>
        );
      })}
    </g>
  );
}

/** A refused step: toward `dir` into cell `i`; `n` counts them. */
export type Bump = { i: number; n: number; dir: Dir };

/** The walker; it leans toward what refused it and springs back. */
export function Walker(props: { w: number; at: number; bump?: Bump | null }) {
  const { w, at, bump } = props;
  const [nx, ny] = bump ? DELTA[bump.dir] : [0, 0];
  const [x, y] = [(at % w) + 0.5, Math.floor(at / w) + 0.5];
  return (
    <g class="maze-walker" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g
        key={bump?.n ?? 0}
        class={bump ? "maze-walker__nudge is-on" : "maze-walker__nudge"}
        style={{ "--nx": String(nx), "--ny": String(ny) }}
      >
        <circle class="maze-walker__halo" r={0.42} />
        <circle class="maze-walker__dot" r={0.28} />
      </g>
    </g>
  );
}

const at = (maze: Maze, i: number) =>
  `translate(${i % maze.w} ${Math.floor(i / maze.w)})`;

/**
 * Everything on the open cells but the walker: start, exit, doors (open
 * while `held` has their key), keys (faded once held), gates as they are at
 * `clock`, and hourglasses. `shake` is a door or gate cell to shake, `turned`
 * the hourglass stepped onto (keyed by `n`, so each time anew).
 */
export function Pieces({
  maze,
  held,
  clock = 0,
  turned,
  shake,
  solved,
}: {
  maze: Maze;
  held: number;
  clock?: number;
  turned?: { i: number; n: number } | null;
  shake?: { i: number; n: number } | null;
  solved?: boolean;
}) {
  const doors: number[] = [];
  const keys: number[] = [];
  maze.door.forEach((k, i) => {
    if (k >= 0) doors.push(i);
  });
  maze.key.forEach((k, i) => {
    if (k >= 0) keys.push(i);
  });
  const shaker = (i: number, tile: JSX.Element) => (
    <g
      key={shake?.i === i ? shake.n : 0}
      class={shake?.i === i ? "maze-shake is-on" : "maze-shake"}
    >
      {tile}
    </g>
  );
  const has = (k: number) => (held & (1 << k)) !== 0;
  return (
    <g class="maze-pieces">
      <g transform={at(maze, maze.start)}>
        <StartRing />
      </g>
      <g transform={at(maze, maze.exit)}>
        <ExitFlag solved={solved} />
      </g>
      {doors.map((i) => {
        const k = maze.door[i] ?? 0;
        return (
          <g key={`d${i}`} transform={at(maze, i)}>
            {shaker(i, <DoorTile k={k} open={has(k)} />)}
          </g>
        );
      })}
      {maze.set.map((n, i) => {
        const gate = gateAt(maze, i, clock);
        if (!gate && n < 0) return null;
        return (
          <g key={`c${i}`} transform={at(maze, i)}>
            {gate ? (
              shaker(i, <GateTile isOpen={gate.isOpen} />)
            ) : (
              <GlassTile turn={turned?.i === i ? turned.n : 0} />
            )}
          </g>
        );
      })}
      {keys.map((i) => {
        const k = maze.key[i] ?? 0;
        return (
          <g key={`k${i}`} transform={at(maze, i)}>
            <g class={has(k) ? "maze-pick is-held" : "maze-pick"}>
              <KeyToken k={k} />
            </g>
          </g>
        );
      })}
    </g>
  );
}
