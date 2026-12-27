import type { ComponentChildren } from "preact";
import type { Maze } from "../../core/types/maze-sim.ts";
import { DELTA, type Dir } from "./steps";
import "./maze-pieces.css";

// The maze board's drawings, shared by the views, the guides and the editor, in
// cell units (a cell spans 0..1): the start ring, the exit flag, the keys and
// their doors, the walker. Each key colour has its own shape too (a: circle,
// b: square, c: triangle, d: diamond), drawn on the key's bow and on its door,
// so a key and its door match without the colour. A picked key fades out; an
// open door fades from a solid tile to a dashed outline. Both stay mounted so
// the change is a transition.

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

/** Where cell `i` is, as a `transform`. */
export const at = (maze: Maze, i: number) =>
  `translate(${i % maze.w} ${Math.floor(i / maze.w)})`;

/** What stands on cell `i`; it shakes when a step onto it was refused. */
export function Shaker(props: {
  i: number;
  bump?: Bump | null;
  children: ComponentChildren;
}) {
  const { i, bump, children } = props;
  const isOn = bump?.i === i;
  return (
    <g key={isOn ? bump.n : 0} class={isOn ? "maze-shake is-on" : "maze-shake"}>
      {children}
    </g>
  );
}

/**
 * Everything on the open cells but the walker: start, exit, doors (open
 * while `held` has their key) and keys (faded once held). `bump` may be at a
 * door, which shakes.
 */
export function Pieces({
  maze,
  held,
  bump,
  solved,
}: {
  maze: Maze;
  held: number;
  bump?: Bump | null;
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
            <Shaker i={i} bump={bump}>
              <DoorTile k={k} open={has(k)} />
            </Shaker>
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
