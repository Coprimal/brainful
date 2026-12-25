import { cellBox, type Point, project, type View } from "../../../core/iso.ts";
import { BOX_INSET, topOf as heightOf } from "../../../core/room.ts";
import {
  crateUnder,
  type State,
  type Yard,
} from "../../../core/types/rewind-sim.ts";
import { facesOf, line, xy } from "../../board/faces.ts";
import type { At, IsoItem } from "../../board/IsoPicture";
import type { Bump as Refused } from "../../board/RoomBoard";
import {
  blockOn,
  crateOn,
  flagOn,
  Planks,
  PushArrow,
  sidesOf,
  walkerOn,
} from "../../board/RoomPieces";
import { prefersStill } from "../../help/script.ts";
import {
  type Back,
  besideOf,
  crateOfLetter,
  facingOf,
  pushOf,
  stayOf,
  viaOf,
} from "./logic.ts";
import "./shapes.css";

// The boxes of a Rewind board, for the view and the guide: the floor, the
// crates, a faint copy of each at the place its last push took it from, with an
// arrow that leads there, the flag and the walker.

const WIDE = 1 - 2 * BOX_INSET;
/** So thin, somebody can stand in it. */
const FLAT = 0.01;
/** How far a crate that has to stay leans to its old place, in cells. */
const LEAN = 0.1;

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(yard: Yard, { at, crates }: State): string {
  const n = crateUnder(yard, crates, at);
  return n < 0 ? `cell ${at}` : `crate ${n}`;
}

/** The highest point ever drawn: somebody on a crate on the highest floor. */
export const topOf = ({ ground }: Yard) => Math.max(2, ...ground) + 2;

/** Not in CSS: a turn draws the pieces in another order, and plays it again. */
const comeIn = (el: SVGGElement | null) => {
  if (!el || prefersStill()) return;
  el.animate([{ opacity: 0 }, {}], {
    duration: 160,
    delay: 120,
    easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    fill: "backwards",
  });
};

/** The copy of a crate; `isFree`: the crate can go there now. */
function Copy({ at, isFree }: { at: At; isFree: boolean }) {
  return (
    <g class={isFree ? "rewind-copy" : "rewind-copy is-off"}>
      {facesOf(at, WIDE, 1).map((on, i) => (
        <path
          key={i}
          class={`rewind-copy__face is-${i}`}
          d={`${line([on(0, 0), on(1, 0), on(1, 1), on(0, 1)])}Z`}
        />
      ))}
      <Planks at={at} />
    </g>
  );
}

/** The key of a crate, on its top; shown once the keys are in use. */
function Key({ at, n }: { at: At; n: number }) {
  const mid = at(WIDE / 2, WIDE / 2, 1);
  return (
    <g class="rewind-key">
      <circle cx={mid.x} cy={mid.y} r={10} />
      <text x={mid.x} y={mid.y + 4.5}>
        {n + 1}
      </text>
    </g>
  );
}

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  yard: Yard,
  state: State,
  moves: string,
  { bump = null, back }: { bump?: Refused | null; back?: Back | null } = {},
): IsoItem[] {
  const { w, ground, flag } = yard;
  const { at, crates } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const asked = crateOfLetter(bump?.letter ?? "");
  const on = crateUnder(yard, crates, at);
  const home = back && crates[back.n];
  const via = home ? viaOf(w, back, home) : undefined;

  const boxes = crates.map(({ cell, z, was }, n): IsoItem => {
    const push = pushOf(yard, state, n);
    const lean = (was ?? { cell }).cell;
    return {
      ...crateOn(`crate ${n}`, spot(cell, z)),
      via: back?.n === n ? via : undefined,
      nudge:
        bump && n === asked
          ? {
              x: LEAN * ((lean % w) - (cell % w)),
              y: LEAN * (Math.floor(lean / w) - Math.floor(cell / w)),
              z: 0,
              n: bump.n,
            }
          : undefined,
      deco: (p) => (
        <>
          <Planks at={p} />
          {push && <PushArrow at={p} dir={push} />}
          {was && <Key at={p} n={n} />}
        </>
      ),
    };
  });

  const copies = crates.flatMap(({ was }, n): IsoItem[] => {
    if (!was) return [];
    const [x, y, z] = spot(was.cell, was.z);
    const isIn = at === was.cell || crates.some((c) => c.cell === was.cell);
    return [
      {
        // A new push is a new copy.
        id: `copy ${n} ${was.cell}`,
        box: cellBox(x, y, z, z + (isIn ? FLAT : 1), BOX_INSET),
        ghost: isIn,
        onCome: comeIn,
        deco: (p) => <Copy at={p} isFree={!stayOf(yard, state, n)} />,
      },
    ];
  });

  // Beside the walker a tap on the top is a step, one on a side sends back.
  const sides = crates.flatMap((crate, n) => {
    if (!crate.was || stayOf(yard, state, n)) return [];
    return (["crate", "copy"] as const).flatMap((kind) => {
      const place = kind === "crate" ? crate : crate.was;
      return place && besideOf(yard, state, kind, n)
        ? sidesOf(`side ${n} ${kind}`, spot(place.cell, place.z))
        : [];
    });
  });

  const isStep = bump !== null && asked < 0;
  const look = facingOf(isStep ? bump.letter : moves);
  return [
    ...ground.map((z, cell) => blockOn(`cell ${cell}`, spot(cell, z))),
    ...copies,
    ...boxes,
    ...sides,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightOf(yard, crates, at)), {
        dir: look,
        bump: isStep ? { dir: look, n: bump.n } : null,
      }),
      via: back && on === back.n ? via : undefined,
    },
  ];
}

/** From the middle of a crate to the middle of its old place. */
function Way({ from, to }: { from: Point; to: Point }) {
  const bend = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + 4 };
  const [dx, dy] = [to.x - bend.x, to.y - bend.y];
  const far = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / far, dy / far];
  const p = (along: number, side: number): Point => ({
    x: to.x + ux * along - uy * side,
    y: to.y + uy * along + ux * side,
  });
  const way = `M${xy(from)}Q${xy(bend)} ${xy(p(-8, 0))}`;
  const head = `${line([p(-9, -7), p(4, 0), p(-9, 7)])}Z`;
  return (
    <>
      <path class="rewind-way is-edge" d={way + head} />
      <path class="rewind-way" d={way} />
      <path class="rewind-way is-head" d={head} />
    </>
  );
}

/** The arrows from the crates to their old places, pale while one has to stay. */
export function WaysBack(props: { yard: Yard; state: State; view: View }) {
  const { yard, state, view } = props;
  const { w } = yard;
  const mid = (cell: number, z: number) =>
    project(view, (cell % w) + 0.5, Math.floor(cell / w) + 0.5, z + 0.5);
  return (
    <>
      {state.crates.map(({ cell, z, was }, n) => {
        if (!was) return null;
        const isOff = stayOf(yard, state, n) !== null;
        return (
          <g
            key={`${n} ${cell} ${was.cell}`}
            class={isOff ? "rewind-back is-off" : "rewind-back"}
          >
            <Way from={mid(cell, z)} to={mid(was.cell, was.z)} />
          </g>
        );
      })}
    </>
  );
}
