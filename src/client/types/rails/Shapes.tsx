import {
  BASE,
  type Box,
  cellBox,
  type Dir,
  type Point,
} from "../../../core/iso.ts";
import { type Boxed, topOf as heightOf } from "../../../core/room.ts";
import {
  blocksOf,
  blockUnder,
  inWay,
  type Rail,
  type State,
  type Yard,
} from "../../../core/types/rails-sim.ts";
import { facesOf, line } from "../../board/faces.ts";
import { type At, type IsoItem, ink } from "../../board/IsoPicture";
import type { Spot } from "../../board/isoTurn";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";
import { prefersStill } from "../../help/script.ts";
import { blockOfLetter, letterOn, wayOf } from "./logic.ts";
import "./shapes.css";

// The boxes of an On Rails board, for the view and the guide: the floor, the
// rails, their blocks, gems, the flag and the walker.

const BLOCK = "color-mix(in oklab, var(--board-key-3) 66%, var(--board-cell))";
const METAL = "color-mix(in oklab, var(--board-ink) 48%, var(--board-cell))";
/** A rail that takes a tap. */
const LIT = "var(--board-key-3)";

/** The room beside a block in its cell, and how wide it is. */
const IN = 0.1;
const WIDE = 1 - 2 * IN;
/** How far a block that can't start leans, in cells or steps. */
const LEAN = 0.16;

// Not in CSS: a turn draws the blocks in another order, and where the browser
// has no `moveBefore` both would play again.
const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

/** The arrows of a block point back only once it is there. */
const comeIn = (el: SVGPathElement | null) => {
  if (!el || prefersStill()) return;
  el.animate([{ opacity: 0 }, {}], {
    duration: 160,
    delay: 200,
    easing: EASE,
    fill: "backwards",
  });
};

const flash = (el: SVGPathElement | null) => {
  el?.animate(
    [{ opacity: 0.6 }, { opacity: 0.6, offset: 0.45 }, { opacity: 0 }],
    { duration: 480, easing: EASE },
  );
};

const shape = (points: readonly Point[]) => `${line(points)}Z`;

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" || kind === "gem" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(yard: Yard, { at, gone }: State): string {
  const n = blockUnder(yard, blocksOf(yard, gone), at);
  return n < 0 ? `cell ${at}` : `block ${n}`;
}

/** The highest point ever drawn: the walker or the flag on the highest top. */
export const topOf = ({ ground, rails }: Yard) =>
  Math.max(...ground, ...rails.flatMap((r) => r.stops.map((s) => s.z + 1))) +
  1.45;

/** An arrow on each side it can lie on, the way the block goes. */
function goes(at: At, way: Spot) {
  const o = at(0, 0, 0);
  const faces = [
    { mid: [at(1, 0, 0).y > o.y ? WIDE : 0, 0.5 * WIDE, 0.5], normal: 0 },
    { mid: [0.5 * WIDE, at(0, 1, 0).y > o.y ? WIDE : 0, 0.5], normal: 1 },
    { mid: [0.5 * WIDE, 0.5 * WIDE, 1], normal: 2 },
  ] as const;
  const to = [way.x, way.y, way.z].map(Math.sign);
  const along = to.findIndex((v) => v !== 0);
  return faces
    .filter((f) => f.normal !== along)
    .map(({ mid, normal }) => {
      const side = 3 - along - normal;
      const p = (a: number, b: number) => {
        const v = mid.map((m, i) => {
          if (i === along) return m + a * (to[i] as number);
          return i === side ? m + b : m;
        }) as [number, number, number];
        return at(...v);
      };
      return shape([
        p(-0.28, -0.06),
        p(0.02, -0.06),
        p(0.02, -0.19),
        p(0.29, 0),
        p(0.02, 0.19),
        p(0.02, 0.06),
        p(-0.28, 0.06),
      ]);
    })
    .join("");
}

/** The way out of the board of a box that stops something: it flashes. */
const Flash = ({
  faces,
  n,
}: {
  faces: ReturnType<typeof facesOf>;
  n: number;
}) => (
  <path
    key={`flash ${n}`}
    ref={flash}
    class="rails-flash"
    d={faces
      .map((on) => shape([on(0, 0), on(1, 0), on(1, 1), on(0, 1)]))
      .join("")}
  />
);

/** Where a tap on a rail counts: wider than the rail, clear of its block. */
function targetsOf(
  { w }: Yard,
  { dir, stops }: Rail,
  isGone: boolean,
): readonly Box[] {
  const xy = ({ cell }: Boxed) => [cell % w, Math.floor(cell / w)] as const;
  const [first, last] = [stops[0] as Boxed, stops[stops.length - 1] as Boxed];
  if (dir === "^") {
    const [x, y] = xy(first);
    if (isGone) return [cellBox(x, y, first.z, last.z, IN)];
    const [z0, z1] = [first.z + 1, last.z + 1];
    // Both posts, and between their caps: not the top of the block, which is
    // there to step onto.
    return [
      { x0: x + 0.72, x1: x + 1, y0: y, y1: y + 0.28, z0, z1 },
      { x0: x, x1: x + 0.28, y0: y + 0.72, y1: y + 1, z0, z1 },
      cellBox(x, y, z1 - 0.1, z1, 0.29),
    ];
  }
  const free = isGone ? stops.slice(0, -1) : stops.slice(1);
  const at = free.map(xy);
  const [xs, ys] = [at.map(([x]) => x), at.map(([, y]) => y)];
  const { z } = first;
  return [
    {
      x0: Math.min(...xs) + IN,
      x1: Math.max(...xs) + 1 - IN,
      y0: Math.min(...ys) + IN,
      y1: Math.max(...ys) + 1 - IN,
      z0: z - 0.1,
      z1: z,
    },
  ];
}

/**
 * The rail of block `n`: always seen, both ends marked; `isLit`: a tap on it
 * sends the block.
 */
function railOn(
  yard: Yard,
  { dir, stops }: Rail,
  n: number,
  isLit: boolean,
): IsoItem[] {
  const { w, ground } = yard;
  const id = (part: string) => `rail ${n} ${part}`;
  const metal = isLit ? LIT : METAL;
  const cap = ink(metal, 30);
  const bar = (part: string, box: Box, color = metal): IsoItem => ({
    id: id(part),
    box,
    color,
    ghost: true,
  });
  const xy = ({ cell }: Boxed) => [cell % w, Math.floor(cell / w)] as const;
  const [first, last] = [stops[0] as Boxed, stops[stops.length - 1] as Boxed];

  if (dir === "^") {
    // Two thin posts at corners of the cell, with a cap where the block stops;
    // all of it stays inside the cell, or the next one could not hide it.
    const [x, y] = xy(first);
    const floor = ground[first.cell] ?? 0;
    const top = last.z + 1;
    return [
      [0.9, 0.04],
      [0.04, 0.9],
    ].flatMap(([dx = 0, dy = 0], i) => {
      const box = (more: number, z0: number, z1: number): Box => ({
        x0: x + dx - more,
        x1: x + dx + 0.06 + more,
        y0: y + dy - more,
        y1: y + dy + 0.06 + more,
        z0,
        z1,
      });
      return [
        bar(`post ${i}`, box(0, floor, top)),
        bar(`cap ${i}`, box(0.03, top, top + 0.1), cap),
        ...(first.z > floor
          ? [bar(`foot ${i}`, box(0.03, first.z - 0.1, first.z), cap)]
          : []),
      ];
    });
  }

  // Sideways: a groove where the floor carries it, a bar in the air elsewhere.
  const isOnX = dir === "L" || dir === "R";
  const cells = dir === "L" || dir === "U" ? [...stops].reverse() : stops;
  const [x, y] = xy(cells[0] as Boxed);
  const { z } = first;
  /** Along the rail from its first cell, and across it. */
  const box = (
    a0: number,
    a1: number,
    half: number,
    z0: number,
    z1: number,
  ): Box => {
    const [b0, b1] = [0.5 - half, 0.5 + half];
    return isOnX
      ? { x0: x + a0, x1: x + a1, y0: y + b0, y1: y + b1, z0, z1 }
      : { x0: x + b0, x1: x + b1, y0: y + a0, y1: y + a1, z0, z1 };
  };
  const isLow = (i: number) => (ground[cells[i]?.cell ?? 0] ?? 0) < z;
  const long = cells.length;
  const out: IsoItem[] = [];
  for (let from = 0; from < long; ) {
    let to = from + 1;
    while (to < long && isLow(to) === isLow(from)) to++;
    const [isStart, isEnd] = [from === 0, to === long];
    if (isLow(from)) {
      const top = z - 0.02;
      out.push(
        bar(
          `bar ${from}`,
          box(
            from + (isStart ? 0.1 : 0),
            to - (isEnd ? 0.1 : 0),
            0.07,
            z - 0.1,
            top,
          ),
        ),
      );
      const ends = [...(isStart ? [0.02] : []), ...(isEnd ? [long - 0.1] : [])];
      for (const a of ends) {
        const cell = cells[Math.floor(a)] as Boxed;
        out.push(
          bar(
            `leg ${a}`,
            box(a, a + 0.08, 0.06, ground[cell.cell] ?? 0, z - 0.2),
          ),
          bar(`end ${a}`, box(a, a + 0.08, 0.16, z - 0.2, top), cap),
        );
      }
    } else {
      const flat = box(from, to, 0.5, z, z);
      const [a0, a1] = [isStart ? 0.12 : 0, to - from - (isEnd ? 0.12 : 0)];
      out.push({
        id: id(`groove ${from}`),
        box: flat,
        ghost: true,
        deco: (at) => {
          const band = (half: number, a: number, b: number) => {
            const p = (along: number, across: number) =>
              isOnX ? at(along, across, 0) : at(across, along, 0);
            return shape([
              p(a, 0.5 - half),
              p(b, 0.5 - half),
              p(b, 0.5 + half),
              p(a, 0.5 + half),
            ]);
          };
          const far = to - from;
          return (
            <>
              <path
                class="rails-groove"
                data-on={isLit ? "" : undefined}
                d={band(0.09, a0, a1)}
              />
              {isStart && (
                <path
                  class="rails-stop"
                  data-on={isLit ? "" : undefined}
                  d={band(0.24, 0.06, 0.15)}
                />
              )}
              {isEnd && (
                <path
                  class="rails-stop"
                  data-on={isLit ? "" : undefined}
                  d={band(0.24, far - 0.15, far - 0.06)}
                />
              )}
            </>
          );
        },
      });
    }
    from = to;
  }
  return out;
}

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  yard: Yard,
  state: State,
  dir: Dir,
  bump: { letter: string; n: number } | null = null,
): IsoItem[] {
  const { w, ground, rails, flag } = yard;
  const { at, gone, left } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const blocks = blocksOf(yard, gone);
  const on = blockUnder(yard, blocks, at);

  // A block that can't start leans its way, and what is in the way flashes.
  const stuck = bump ? blockOfLetter(bump.letter) : -1;
  const way = stuck < 0 ? null : wayOf(yard, stuck, gone[stuck] === true);
  const stop = stuck < 0 ? null : inWay(yard, state, stuck);
  const nudge = bump &&
    way && {
      x: LEAN * Math.sign(way.x),
      y: LEAN * Math.sign(way.y),
      z: LEAN * Math.sign(way.z),
      n: bump.n,
    };
  const isHit = (id: string) =>
    stop?.isWalker === true && id === under(yard, state);

  /** Where a block comes from: that way it goes, its rider too. */
  const viaOf = (n: number): Spot[] => [wayOf(yard, n, gone[n] === true)];

  const floors = ground.map((z, cell): IsoItem => {
    const item = blockOn(`cell ${cell}`, spot(cell, z));
    if (!isHit(item.id)) return item;
    return {
      ...item,
      deco: (at) => (
        <Flash faces={facesOf(at, 1, BASE + z).slice(2)} n={bump?.n ?? 0} />
      ),
    };
  });

  const cubes = blocks.map(({ cell, z }, n): IsoItem => {
    const [x, y] = spot(cell, z);
    const id = `block ${n}`;
    const next = wayOf(yard, n, gone[n] === true);
    return {
      id,
      box: cellBox(x, y, z, z + 1, IN),
      room: IN,
      color: BLOCK,
      via: viaOf(n),
      nudge: (n === stuck && nudge) || undefined,
      deco: (at) => {
        const mid = at(0.5 * WIDE, 0.5 * WIDE, 1);
        return (
          <>
            <path
              key={gone[n] ? "back" : "on"}
              ref={comeIn}
              class="rails-go"
              d={goes(at, next)}
            />
            {(stop?.blocks.includes(n) || isHit(id)) && (
              <Flash faces={facesOf(at, WIDE, 1)} n={bump?.n ?? 0} />
            )}
            <g class="rails-key">
              <circle cx={mid.x} cy={mid.y} r={9} />
              <text x={mid.x} y={mid.y + 4}>
                {n + 1}
              </text>
            </g>
          </>
        );
      },
    };
  });

  // The shade of each block on the floor: nobody walks there, however high the
  // block is. Under one that stands on the floor it is not seen.
  const shades = blocks.map(({ cell }, n): IsoItem => {
    const z = ground[cell] ?? 0;
    const [x, y] = spot(cell, z);
    const { x: dx, y: dy } = wayOf(yard, n, gone[n] === true);
    const from = ground[cell + dx + dy * w] ?? z;
    return {
      id: `shade ${n}`,
      box: cellBox(x, y, z, z, IN),
      room: IN,
      ghost: true,
      via: [{ x: dx, y: dy, z: from - z }],
      deco: (at) => (
        <path
          class="rails-shade"
          d={shape([
            at(0, 0, 0),
            at(WIDE, 0, 0),
            at(WIDE, WIDE, 0),
            at(0, WIDE, 0),
          ])}
        />
      ),
    };
  });

  /**
   * A tap on a block beside the walker is a step onto it, so the rail takes the
   * tap that sends it, once nothing is in its way.
   */
  const isSent = rails.map((_, n) => {
    if (letterOn(yard, state, `block ${n}`) === String(n + 1)) return false;
    const { blocks: inIt, isWalker } = inWay(yard, state, n);
    return inIt.length === 0 && !isWalker;
  });
  const sends = rails.flatMap((rail, n): IsoItem[] =>
    isSent[n]
      ? targetsOf(yard, rail, gone[n] === true).map((box) => ({
          id: `send ${n}`,
          box,
        }))
      : [],
  );

  const lean: Bump | null =
    bump && stuck < 0 ? { dir: bump.letter as Dir, n: bump.n } : null;
  return [
    ...floors,
    ...shades,
    ...rails.flatMap((rail, n) => railOn(yard, rail, n, isSent[n] === true)),
    ...cubes,
    ...sends,
    ...left.map((cell) => gemOn(`gem ${cell}`, spot(cell, ground[cell] ?? 0))),
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightOf(yard, blocks, at)), {
        dir: lean?.dir ?? dir,
        bump: lean,
      }),
      via: on < 0 ? undefined : viaOf(on),
      nudge: (on === stuck && nudge) || undefined,
    },
  ];
}
