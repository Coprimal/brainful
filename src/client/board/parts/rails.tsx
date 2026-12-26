import { type Box, cellBox, type Dir, type Point } from "../../../core/iso.ts";
import type { Boxed } from "../../../core/room.ts";
import { prefersStill } from "../../help/script.ts";
import { facesOf, line } from "../faces.ts";
import { type At, type IsoItem, ink } from "../IsoPicture";
import type { Spot } from "../isoTurn";
import "./rails.css";

// Rails with their blocks, the shade of a block and where a tap on a rail
// counts, drawn once for every type that has them.

const BLOCK = "color-mix(in oklab, var(--board-key-3) 66%, var(--board-cell))";
const METAL = "color-mix(in oklab, var(--board-ink) 48%, var(--board-cell))";
/** A rail that takes a tap. */
const LIT = "var(--board-key-3)";

/** The room beside a block in its cell, and how wide it is. */
const IN = 0.1;
const WIDE = 1 - 2 * IN;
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

/**
 * The way a block goes first, `^` being up, and every place of it, from where
 * it starts to the other end.
 */
type Rail = { dir: Dir | "^"; stops: readonly Boxed[] };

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
export const Flash = ({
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
export function targetsOf(
  w: number,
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
 * The rail of a block: always seen, both ends marked; `isLit`: a tap on it
 * sends the block. `name`: what the ids of its parts begin with; `ground`: how
 * high each cell of the board is, which is `w` wide.
 */
export function railOn(
  name: string,
  { w, ground }: { w: number; ground: readonly number[] },
  { dir, stops }: Rail,
  isLit: boolean,
): IsoItem[] {
  const id = (part: string) => `${name} ${part}`;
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

type Block = {
  /** The way it goes next, in cells and steps. */
  next: Spot;
  /** It is at its other end. */
  isGone: boolean;
  /** The number on its top. */
  digit: number;
  /** It stops something: it flashes, once for each number. */
  flash: number | null;
  /** It can't start: how far it leans. */
  nudge?: IsoItem["nudge"];
};

/** A block on its rail, `z` being the height of its foot. */
export const railBlockOn = (
  id: string,
  [x, y, z]: readonly [number, number, number],
  { next, isGone, digit, flash: hit, nudge }: Block,
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + 1, IN),
  room: IN,
  color: BLOCK,
  // Where it comes from: that way it goes.
  via: [next],
  nudge,
  deco: (at) => {
    const mid = at(0.5 * WIDE, 0.5 * WIDE, 1);
    return (
      <>
        <path
          key={isGone ? "back" : "on"}
          ref={comeIn}
          class="rails-go"
          d={goes(at, next)}
        />
        {hit !== null && <Flash faces={facesOf(at, WIDE, 1)} n={hit} />}
        <g class="rails-key">
          <circle cx={mid.x} cy={mid.y} r={9} />
          <text x={mid.x} y={mid.y + 4}>
            {digit}
          </text>
        </g>
      </>
    );
  },
});

/**
 * The shade of a block on the floor: nobody walks there, however high the block
 * is. Under one that stands on the floor it is not seen. `from`: where it comes
 * from, as far as that is from here.
 */
export const railShadeOn = (
  id: string,
  [x, y, z]: readonly [number, number, number],
  from: Spot,
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z, IN),
  room: IN,
  ghost: true,
  via: [from],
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
});
