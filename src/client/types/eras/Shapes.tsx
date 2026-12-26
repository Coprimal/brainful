import type { ComponentChildren } from "preact";
import {
  type Era,
  isTree,
  type Place,
  type State,
} from "../../../core/types/eras-sim.ts";
import { DELTA, type Dir } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import "./shapes.css";

// The drawings of Then and Now, shared by the view and the guide, in cell
// units (a cell spans 0..1).

/** Puts its children on cell `i` of a board `w` wide; moves glide there. */
export function At({
  i,
  w,
  children,
}: {
  i: number;
  w: number;
  children: ComponentChildren;
}) {
  return (
    <g
      class="eras-at"
      style={{ transform: `translate(${i % w}px, ${Math.floor(i / w)}px)` }}
    >
      {children}
    </g>
  );
}

export function Crate() {
  return (
    <g class="eras-crate">
      <rect
        class="eras-crate__box"
        x={0.11}
        y={0.11}
        width={0.78}
        height={0.78}
        rx={0.13}
      />
      <rect x={0.24} y={0.24} width={0.52} height={0.52} rx={0.04} />
      <path d="M0.26 0.74L0.74 0.26" />
    </g>
  );
}

/** The walker: a round figure whose eyes look the way it last went. */
export function Walker({ dir }: { dir: Dir }) {
  const [dx, dy] = DELTA[dir];
  return (
    <g>
      <circle class="eras-walker__body" cx={0.5} cy={0.5} r={0.33} />
      <g
        class="eras-walker__eyes"
        style={{ transform: `translate(${dx * 0.09}px, ${dy * 0.09}px)` }}
      >
        <circle cx={0.4} cy={0.48} r={0.062} />
        <circle cx={0.6} cy={0.48} r={0.062} />
      </g>
    </g>
  );
}

/** Where the walker would come out in the other time. */
export function Ring() {
  return (
    <g class="eras-ring">
      {/* Keeps the dashes readable on a wall, a tree or a crate */}
      <circle class="eras-ring__under" cx={0.5} cy={0.5} r={0.36} />
      <circle class="eras-ring__dash" cx={0.5} cy={0.5} r={0.36} />
    </g>
  );
}

/** The flag; `faint`: only its outline, in the time where it does not count. */
export function Flag({ faint }: { faint?: boolean }) {
  return (
    <g class={faint ? "eras-flag is-faint" : "eras-flag"}>
      <circle class="eras-flag__disc" cx={0.5} cy={0.5} r={0.38} />
      <path d="M0.4 0.25V0.77" />
      <path class="eras-flag__cloth" d="M0.42 0.25L0.71 0.37L0.42 0.49Z" />
    </g>
  );
}

/** A sapling on its patch of soil, which shows around a crate on it too. */
export function Sprout() {
  return (
    <g class="eras-sprout">
      <rect
        class="eras-sprout__soil"
        x={0.03}
        y={0.03}
        width={0.94}
        height={0.94}
        rx={0.16}
      />
      <path class="eras-sprout__stem" d="M0.5 0.75V0.47" />
      <path d="M0.5 0.53C0.32 0.53 0.27 0.42 0.27 0.32C0.42 0.32 0.5 0.4 0.5 0.53Z" />
      <path d="M0.5 0.47C0.5 0.34 0.58 0.25 0.74 0.25C0.74 0.38 0.66 0.47 0.5 0.47Z" />
    </g>
  );
}

/** A tree that fills its cell. */
export function Tree() {
  return (
    <g class="eras-tree">
      <rect
        class="eras-tree__tile"
        x={0.03}
        y={0.03}
        width={0.94}
        height={0.94}
        rx={0.16}
      />
      <rect
        class="eras-tree__trunk"
        x={0.44}
        y={0.66}
        width={0.12}
        height={0.25}
        rx={0.03}
      />
      <path d="M0.27 0.73A0.18 0.18 0 0 1 0.2 0.4A0.2 0.2 0 0 1 0.35 0.2A0.18 0.18 0 0 1 0.65 0.2A0.2 0.2 0 0 1 0.8 0.4A0.18 0.18 0 0 1 0.73 0.73Z" />
    </g>
  );
}

/** A ruin then: a whole wall, of bricks, to tell it from the walls that stay. */
export function Bricks() {
  return (
    <g class="eras-bricks">
      <rect class="eras-bricks__joints" width={1} height={1} />
      <path d="M0.03 0.04H0.47V0.31H0.03ZM0.53 0.04H0.97V0.31H0.53ZM0.03 0.37H0.22V0.63H0.03ZM0.28 0.37H0.72V0.63H0.28ZM0.78 0.37H0.97V0.63H0.78ZM0.03 0.69H0.47V0.96H0.03ZM0.53 0.69H0.97V0.96H0.53Z" />
    </g>
  );
}

/** A ruin now: open floor with a few low stones. */
export function Rubble() {
  return (
    <g class="eras-bricks">
      <rect x={0.08} y={0.71} width={0.27} height={0.19} rx={0.05} />
      <rect x={0.41} y={0.8} width={0.18} height={0.11} rx={0.04} />
      <rect x={0.66} y={0.7} width={0.26} height={0.21} rx={0.05} />
      <rect x={0.72} y={0.1} width={0.19} height={0.13} rx={0.04} />
      <rect x={0.1} y={0.12} width={0.15} height={0.12} rx={0.04} />
    </g>
  );
}

/**
 * The room as it is in `era`, without the walker. Both times take the same
 * state, so a push in the past is seen in both at once. `shaken`: the crate on
 * this cell shakes, anew for each `n`.
 */
export function Scene({
  place,
  state,
  era,
  shaken,
}: {
  place: Place;
  state: State;
  era: Era;
  shaken?: { cell: number; n: number } | null;
}) {
  const { w, h, cells, flag } = place;
  const isNow = era === "now";
  const put = (char: string, draw: (i: number) => ComponentChildren) =>
    cells.map((c, i) =>
      c === char ? (
        <g key={i} transform={`translate(${i % w} ${Math.floor(i / w)})`}>
          {draw(i)}
        </g>
      ) : null,
    );
  return (
    <>
      <WallBlocks board={{ w, h, walls: cells.map((c) => c === "#") }} />
      {put("r", () => (isNow ? <Rubble /> : <Bricks />))}
      {put("t", (i) => (
        <>
          <g class={isNow ? "eras-past" : undefined}>
            <Sprout />
          </g>
          {isNow && (
            <g
              class={
                isTree(place, state.then, i) ? "eras-grow is-tree" : "eras-grow"
              }
            >
              <Tree />
            </g>
          )}
        </>
      ))}
      <g transform={`translate(${flag % w} ${Math.floor(flag / w)})`}>
        <Flag faint={!isNow} />
      </g>
      {/* By the crate's own index, so each one glides to its new cell */}
      {state[era].map((c, k) => (
        <At key={k} i={c} w={w}>
          <g
            key={shaken?.cell === c ? shaken.n : 0}
            class={shaken?.cell === c ? "eras-shake" : undefined}
          >
            <Crate />
          </g>
        </At>
      ))}
    </>
  );
}
