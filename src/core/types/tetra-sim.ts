import {
  after,
  isSolved,
  type Solid,
  shortestTurns,
  type Turn,
} from "../layers.ts";

// The rules of the tetra type (Color Pyramid) without zod, for `tetra.ts`
// (after its schema parse) and the client's view, whose lazy chunk must not
// carry zod.
//
// A pyramid of four equal sides, nine small triangles on each. Its corners are
// 0 on top and 1 to 3 around the floor; side i is the one across from corner
// i. A turn is the corner, the part and the way, a third of a circle: `0r+`.
// The part `t` is the corner's tip alone, `r` the row under it with the tip,
// `b` the lowest layer alone; `+` is clockwise as seen from outside, looking
// at that corner. A level is the turns that mixed a solved pyramid.

/** The most turns of a mix. */
export const MAX_MIX = 15;
export const CORNERS = [0, 1, 2, 3] as const;
export type Corner = (typeof CORNERS)[number];
export const PARTS = ["t", "r", "b"] as const;
export type Part = (typeof PARTS)[number];

/** A level's `data` once it has passed its type's schema. */
export type TetraData = { mix: string[] };

/** A sticker's middle by its heights over the four sides, in ninths of the
 * pyramid's own: they add up to 9, and are 0 over the side it is on. */
export type Heights = readonly [number, number, number, number];
export type Place = { heights: Heights; side: Corner };

/** The other three corners, clockwise as seen from outside at each corner. */
export const RING: readonly (readonly [Corner, Corner, Corner])[] = [
  [1, 2, 3],
  [0, 3, 2],
  [0, 1, 3],
  [0, 2, 1],
];

const othersOf = (i: Corner) => CORNERS.filter((k) => k !== i);

const placesOf = (): Place[] =>
  CORNERS.flatMap((side) => {
    const [a = 0, b = 0, c = 0] = othersOf(side);
    // The six triangles that stand like the side itself, then the three others.
    return (
      [
        [1, 2],
        [2, 1],
      ] as const
    ).flatMap(([low, rows]) => {
      const out: Place[] = [];
      for (let i = 0; i <= rows; i++)
        for (let j = 0; i + j <= rows; j++) {
          const heights: [number, number, number, number] = [0, 0, 0, 0];
          heights[a] = 3 * i + low;
          heights[b] = 3 * j + low;
          heights[c] = 3 * (rows - i - j) + low;
          out.push({ heights, side });
        }
      return out;
    });
  });

export const PLACES: readonly Place[] = placesOf();

/** Whether a sticker is in a part of a corner. */
export const isIn = ({ heights }: Place, corner: Corner, part: Part) => {
  const layer = Math.floor(heights[corner] / 3);
  if (part === "t") return layer === 2;
  return part === "r" ? layer >= 1 : layer === 0;
};

function build(): Solid {
  const index = new Map(PLACES.map((p, i) => [p.heights.join(), i]));
  const turns = new Map<Turn, number[]>();
  for (const corner of CORNERS)
    for (const part of PARTS) {
      const [a, b, c] = RING[corner] ?? [0, 0, 0];
      // Where each sticker of the part goes: its other heights pass round.
      const to = PLACES.map((p, i) => {
        if (!isIn(p, corner, part)) return i;
        const next = [...p.heights];
        next[b] = p.heights[a];
        next[c] = p.heights[b];
        next[a] = p.heights[c];
        return index.get(next.join()) ?? i;
      });
      const from: number[] = [];
      to.forEach((place, i) => {
        from[place] = i;
      });
      turns.set(`${corner}${part}+`, from);
      turns.set(`${corner}${part}-`, to);
    }
  return {
    turns,
    sideOf: PLACES.map((p) => p.side),
    solved: PLACES.map((p) => "abcd"[p.side]).join(""),
  };
}

export const PYRAMID: Solid = build();

/** The mixed pyramid a level starts from. */
export const startOf = ({ mix }: TetraData): string =>
  mix.reduce((s, turn) => after(PYRAMID, s, turn), PYRAMID.solved);

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { mix } = data as Record<string, unknown>;
  if (!Array.isArray(mix) || mix.length < 1 || mix.length > MAX_MIX)
    return "mix-length";
  if (!mix.every((m) => typeof m === "string" && PYRAMID.turns.has(m)))
    return "not-a-move";
  return isSolved(PYRAMID, startOf({ mix })) ? "solved" : null;
}

/** The three stickers right under each tip: they always stay together, and no
 * turn of a row takes them from their corner. */
const UNDER = CORNERS.map((corner) =>
  PLACES.flatMap((p, i) => (p.heights[corner] === 5 ? i : [])),
);
/** A sticker of each tip, and the one right under it. */
const TIPS = CORNERS.map((corner) => {
  const tip = PLACES.findIndex((p) => p.heights[corner] === 7);
  const { side } = PLACES[tip] ?? { side: 0 };
  const under = UNDER[corner]?.find((i) => PLACES[i]?.side === side) ?? tip;
  return { corner, tip, under };
});

/**
 * The position with its colors named after the sides they belong to as the
 * pyramid stands now, and without its tips. The places, and so the names of
 * the turns, stay as they are.
 */
function named(s: string): string {
  const to: Record<string, string> = {};
  UNDER.forEach((under, corner) => {
    // The color those three don't show is that of the side across.
    const there = under.map((i) => s[i]);
    const color = [..."abcd"].find((c) => !there.includes(c)) ?? "";
    to[color] = "abcd"[corner] ?? "";
  });
  let out = "";
  [...s].forEach((color, i) => {
    out += PLACES[i]?.heights.includes(7) ? "." : to[color];
  });
  return out;
}

const ROWS = [...PYRAMID.turns.keys()].filter((m) => m[1] === "r") as Turn[];
/** No position is more turns of rows away. */
const FAR = 11;

/**
 * The fewest turns that solve a position: the rows, whatever the tips do, and
 * then one turn for each tip that looks another way than what is under it.
 */
export function wayHome(s: string): Turn[] {
  const way =
    shortestTurns(
      { turns: ROWS, after: (q, turn) => named(after(PYRAMID, q, turn)) },
      named(s),
      named(PYRAMID.solved),
      FAR,
    ) ?? [];
  let end = way.reduce((q, turn) => after(PYRAMID, q, turn), s);
  for (const { corner, tip, under } of TIPS)
    for (const by of ["+", "-"] as const) {
      if (end[tip] === end[under]) break;
      const next = after(PYRAMID, end, `${corner}t${by}`);
      if (next[tip] !== next[under]) continue;
      way.push(`${corner}t${by}`);
      end = next;
    }
  return way;
}
