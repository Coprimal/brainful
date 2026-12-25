import {
  after,
  isSolved,
  type Solid,
  shortestTurns,
  type Turn,
} from "../layers.ts";

// The rules of the faces type (Color Cube) without zod, for `faces.ts` (after
// its schema parse) and the client's view, whose lazy chunk must not carry
// zod.
//
// A cube of 2x2x2 or 3x3x3 small cubes, its six sides in six colors. Any
// layer turns by a quarter, the middle one too. A turn is the axis, the layer
// from 0 and the way: `z1+` turns the layer z=1 clockwise, as seen from the
// side of the highest layer: `x` from the right, `y` from the front, `z` from
// above. A level is the turns that mixed a solved cube.

/** The most turns of a mix by the cube's size: all a hint can still see. */
export const MAX_MIX = { 2: 14, 3: 8 } as const;
export type Size = keyof typeof MAX_MIX;
export const AXES = ["x", "y", "z"] as const;
export type Axis = 0 | 1 | 2;
export type Vec = readonly [x: number, y: number, z: number];

/** A level's `data` once it has passed its type's schema. */
export type FacesData = { size: number; mix: string[] };

/** Where a sticker is: its small cube, and the way it looks. */
export type Place = { at: Vec; axis: Axis; way: 1 | -1 };
export type Cube = Solid & { size: Size; places: readonly Place[] };

/** A point or a way turned by a quarter about an axis, clockwise. */
export function quarter([x, y, z]: Vec, axis: Axis): Vec {
  if (axis === 0) return [x, -z, y];
  return axis === 1 ? [z, y, -x] : [-y, x, z];
}

/** The way a sticker looks, as a point. */
export const lookOf = ({ axis, way }: Place): Vec => [
  axis === 0 ? way : 0,
  axis === 1 ? way : 0,
  axis === 2 ? way : 0,
];

const placesOf = (size: Size): Place[] => {
  const all = Array.from(
    { length: size ** 3 },
    (_, i): Vec => [
      Math.floor(i / size ** 2),
      Math.floor(i / size) % size,
      i % size,
    ],
  );
  return all.flatMap((at) =>
    ([0, 1, 2] as const).flatMap((axis) =>
      ([-1, 1] as const).flatMap((way) =>
        at[axis] === (way < 0 ? 0 : size - 1) ? [{ at, axis, way }] : [],
      ),
    ),
  );
};

/** Side 0 to 5 of a place: left, right, back, front, below, above. */
export const sideOf = ({ axis, way }: Pick<Place, "axis" | "way">) =>
  axis * 2 + (way > 0 ? 1 : 0);

function build(size: Size): Cube {
  const places = placesOf(size);
  const keyOf = (at: Vec, side: number) => `${at.join()}|${side}`;
  const index = new Map(places.map((p, i) => [keyOf(p.at, sideOf(p)), i]));
  const mid = (size - 1) / 2;
  const turns = new Map<Turn, number[]>();
  for (const axis of [0, 1, 2] as const)
    for (let layer = 0; layer < size; layer++) {
      // Where each sticker of the layer goes.
      const to = places.map((p, i) => {
        if (p.at[axis] !== layer) return i;
        const at = quarter(
          p.at.map((v) => v - mid) as unknown as Vec,
          axis,
        ).map((v) => v + mid) as unknown as Vec;
        const look = quarter(lookOf(p), axis);
        const on = look.findIndex((v) => v !== 0) as Axis;
        const way = (look[on] ?? 0) > 0 ? 1 : -1;
        return index.get(keyOf(at, sideOf({ axis: on, way }))) ?? i;
      });
      const from: number[] = [];
      to.forEach((place, i) => {
        from[place] = i;
      });
      turns.set(`${AXES[axis]}${layer}+`, from);
      turns.set(`${AXES[axis]}${layer}-`, to);
    }
  const sides = places.map(sideOf);
  return {
    size,
    places,
    turns,
    sideOf: sides,
    solved: sides.map((s) => "abcdef"[s]).join(""),
  };
}

const CUBES: Partial<Record<Size, Cube>> = {};
/** The cube of a size, worked out once. */
export function cubeOf(size: number): Cube {
  const n = size === 3 ? 3 : 2;
  CUBES[n] ??= build(n);
  return CUBES[n];
}

/** The axis, the layer and the quarters clockwise of a turn. */
export const partsOf = (turn: string) => ({
  axis: AXES.indexOf(turn[0] as (typeof AXES)[number]) as Axis,
  layer: Number(turn[1]),
  by: turn[2] === "+" ? (1 as const) : (-1 as const),
});

/** The mixed cube a level starts from. */
export const startOf = ({ size, mix }: FacesData): string => {
  const cube = cubeOf(size);
  return mix.reduce((s, turn) => after(cube, s, turn), cube.solved);
};

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { size, mix } = data as Record<string, unknown>;
  if (size !== 2 && size !== 3) return "size";
  if (!Array.isArray(mix) || mix.length < 1 || mix.length > MAX_MIX[size])
    return "mix-length";
  const cube = cubeOf(size);
  if (!mix.every((m) => typeof m === "string" && cube.turns.has(m)))
    return "not-a-move";
  return isSolved(cube, startOf({ size, mix })) ? "solved" : null;
}

const ACROSS: Record<string, string> = {
  a: "b",
  b: "a",
  c: "d",
  d: "c",
  e: "f",
  f: "e",
};

/**
 * The places whose colors tell how the whole cube lies: one corner of the
 * small cube, which then stays where it is, the middles of the sides of the
 * large one.
 */
const FIXED = {
  2: cubeOf(2).places.flatMap((p, i) => (p.at.every((v) => v === 1) ? i : [])),
  3: cubeOf(3).places.flatMap((p, i) =>
    p.at.filter((v) => v === 1).length === 2 ? i : [],
  ),
};

/**
 * The position with its colors named after the sides they belong to as the
 * cube lies now. The places, and so the names of the turns, stay as they are.
 */
function named(cube: Cube, s: string): string {
  const to: Record<string, string> = {};
  for (const i of FIXED[cube.size]) {
    const [color, side] = [s[i] ?? "", cube.solved[i] ?? ""];
    to[color] = side;
    to[ACROSS[color] ?? ""] = ACROSS[side] ?? "";
  }
  let out = "";
  for (const color of s) out += to[color];
  return out;
}

const isMiddle = (cube: Cube, turn: Turn) => cube.size === 3 && turn[1] === "1";

/**
 * The fewest turns that solve a position, or null when they are more than
 * `MAX_MIX`: that never happens to the small cube.
 */
export function wayHome(cube: Cube, s: string): Turn[] | null {
  // Turning one layer of the small cube or the other back is all the same but
  // for how the cube lies: the layers with the fixed corner may stay.
  const turns = [...cube.turns.keys()].filter(
    (m) => cube.size === 3 || m[1] === "0",
  ) as Turn[];
  const step = (q: string, turn: Turn) => {
    const next = after(cube, q, turn);
    // Only a middle layer moves what the colors are named by.
    return isMiddle(cube, turn) ? named(cube, next) : next;
  };
  return shortestTurns(
    { turns, after: step },
    named(cube, s),
    cube.solved,
    MAX_MIX[cube.size],
  );
}
