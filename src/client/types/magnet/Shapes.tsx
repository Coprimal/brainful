import { cellBox } from "../../../core/iso.ts";
import { BOX_INSET, DIRS, topOf as heightOf } from "../../../core/room.ts";
import {
  blockUnder,
  FORCE,
  type Hall,
  reachOf,
  type State,
} from "../../../core/types/magnet-sim.ts";
import { facesOf, line, type OnFace } from "../../board/faces.ts";
import { type At, type IsoItem, ink } from "../../board/IsoPicture";
import type { Bump as Refused } from "../../board/RoomBoard";
import { blockOn, flagOn, walkerOn } from "../../board/RoomPieces";
import { DELTA, type Dir } from "../../board/steps.ts";
import { dirTo, facingOf, flightOf, forceOf, hiddenOf } from "./logic.ts";
import "./shapes.css";

// The boxes of a Magnet board, for the view and the guide: the floor, the metal
// blocks of both kinds, the arrows of the ways they can fly now, the flag and
// the walker with the magnet.

const POLE = { pulled: "var(--board-key-3)", driven: "var(--board-key-2)" };
const poleOf = (isPulled: boolean | undefined) =>
  isPulled ? POLE.pulled : POLE.driven;

const WIDE = 1 - 2 * BOX_INSET;
/** The room beside an arrow in its cell, and how high it hangs. */
const IN = 0.2;
export const HANG = 0.4;
/** How far a block that can't come or go leans, in cells. */
const LEAN = 0.14;

/** Arrow heads on a face: they point at its middle, or away from it. */
function sign(on: OnFace, isIn: boolean, isTop: boolean) {
  const [tip, tail] = isIn ? [0.42, 0.2] : [0.15, 0.37];
  const head = (turn: OnFace) =>
    `${line([turn(tail, 0.35), turn(tip, 0.5), turn(tail, 0.65)])}Z`;
  return [
    head(on),
    head((a, b) => on(1 - a, b)),
    ...(isTop ? [head((a, b) => on(b, a)), head((a, b) => on(b, 1 - a))] : []),
  ].join("");
}

/** What the walker carries. */
const MAGNET = (
  <g transform="translate(20.1 -14.1) rotate(12)">
    <path class="magnet-shoe is-edge" d="M-6 -8V0A6 6 0 0 0 6 0V-8" />
    <path class="magnet-shoe" d="M-6 -8V0A6 6 0 0 0 6 0V-8" />
    <path class="magnet-shoe is-tip" d="M-6 -8V-5M6 -8V-5" />
  </g>
);

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(hall: Hall, { at, blocks }: State): string {
  const n = blockUnder(hall, blocks, at);
  return n < 0 ? `cell ${at}` : `block ${n}`;
}

/** The highest point ever drawn: the flag's pole. A block never goes up. */
export const topOf = ({ ground, blocks }: Hall) =>
  Math.max(...ground, ...blocks.map((b) => b.z + 1)) + 1.45;

/** An arrow in the air of `cell`: this way the block would fly. */
function arrow(
  { w }: Hall,
  cell: number,
  z: number,
  dir: Dir,
  isPulled: boolean,
): Omit<IsoItem, "id"> {
  const [dx, dy] = DELTA[dir];
  return {
    box: cellBox(cell % w, Math.floor(cell / w), z + HANG, z + HANG + 0.1, IN),
    deco: (at) => (
      <g class="magnet-way" style={{ stroke: ink(poleOf(isPulled), 18) }}>
        {[-0.22, 0.12].map((off) => {
          const p = (along: number, side: number) =>
            at(
              0.5 - IN + dx * (off + along) - dy * side,
              0.5 - IN + dy * (off + along) + dx * side,
              0,
            );
          return (
            <path
              key={off}
              d={line([p(-0.06, -0.2), p(0.14, 0), p(-0.06, 0.2)])}
            />
          );
        })}
      </g>
    ),
  };
}

const BACK = { U: "D", D: "U", L: "R", R: "L" } as const;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  hall: Hall,
  state: State,
  moves: string,
  before: State | null = null,
  bump: Refused | null = null,
): IsoItem[] {
  const { w, ground, isPulled, flag } = hall;
  const { at, blocks } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const flight = forceOf(moves.slice(-1))
    ? flightOf(hall, state, before)
    : null;

  // A block in reach that can't come or go leans its way.
  const force = forceOf(bump?.letter ?? "");
  const stuck = force ? reachOf(hall, state, force).n : -1;
  const hidden = hiddenOf(bump?.letter ?? "");
  const nudgeOf = (n: number) => {
    // One behind another leans to the walker, whatever its kind.
    const dir = n === hidden && dirTo(w, blocks[n]?.cell ?? at, at);
    if (dir && bump) {
      const [x, y] = DELTA[dir];
      return { x: LEAN * x, y: LEAN * y, z: 0, n: bump.n };
    }
    if (n !== stuck || !force || !bump) return undefined;
    const [x, y] = DELTA[isPulled[n] ? BACK[force] : force];
    return { x: LEAN * x, y: LEAN * y, z: 0, n: bump.n };
  };

  const metal = blocks.map(({ cell, z }, n): IsoItem => {
    const [x, y] = spot(cell, z);
    return {
      id: `block ${n}`,
      box: cellBox(x, y, z, z + 1, BOX_INSET),
      room: BOX_INSET,
      color: `color-mix(in oklab, ${poleOf(isPulled[n])} 78%, var(--board-cell))`,
      via: n === flight?.n ? flight.via : undefined,
      nudge: nudgeOf(n),
      deco: (p) =>
        facesOf(p, WIDE, 1).map((on, i) => (
          <g key={i}>
            <path
              class="magnet-rim"
              d={`${line([on(0.08, 0.08), on(0.92, 0.08), on(0.92, 0.92), on(0.08, 0.92)])}Z`}
            />
            <path
              class="magnet-sign"
              d={sign(on, isPulled[n] === true, i === 2)}
            />
          </g>
        )),
    };
  });

  const ways = DIRS.flatMap((dir): IsoItem[] => {
    const { n, lane } = reachOf(hall, state, dir);
    const isIn = isPulled[n] === true;
    return lane.map((cell, i) => ({
      id: `fly ${FORCE[dir]} ${i}`,
      // A tap on the cell beside the walker is a step.
      ghost: isIn && i === lane.length - 1,
      ...arrow(hall, cell, blocks[n]?.z ?? 0, isIn ? BACK[dir] : dir, isIn),
    }));
  });

  const look = facingOf(bump && hidden < 0 ? bump.letter : moves);
  return [
    ...ground.map((z, cell) => blockOn(`cell ${cell}`, spot(cell, z))),
    ...metal,
    ...ways,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    walkerOn(spot(at, heightOf(hall, blocks, at)), {
      dir: look,
      bump: bump && !force && hidden < 0 ? { dir: look, n: bump.n } : null,
      beside: MAGNET,
    }),
  ];
}

/** How far the magnet reached for nothing: a line that fades. */
export function Beam(props: {
  hall: Hall;
  state: State;
  bump: Refused | null;
  at: At;
}) {
  const { hall, state, bump, at } = props;
  const dir = forceOf(bump?.letter ?? "");
  if (!bump || !dir) return null;
  const [x, y] = [state.at % hall.w, Math.floor(state.at / hall.w)];
  const z = heightOf(hall, state.blocks, state.at) + HANG;
  const [dx, dy] = DELTA[dir];
  const p = (far: number) => at(x + 0.5 + dx * far, y + 0.5 + dy * far, z);
  const far = reachOf(hall, state, dir).cells.length + 0.5;
  return <path key={bump.n} class="magnet-beam" d={line([p(0.3), p(far)])} />;
}
