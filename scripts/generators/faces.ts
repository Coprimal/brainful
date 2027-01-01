// Makes boards of Color Cube. Few cubes are up to three turns away once it may
// lie as it likes, so all easy and medium ones are listed and picked from; the
// hard ones are mixed at random.
import { after, backOf, type Turn } from "../../src/core/layers.ts";
import { direct } from "../../src/core/types/faces.ts";
import {
  type Cube,
  cubeOf,
  type FacesData,
  type Size,
  startOf,
  wayHome,
} from "../../src/core/types/faces-sim.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

const SIZES: readonly Size[] = [2, 3];
/** The most turns to a cube that is listed. */
const LISTED = 3;

/** The turns of the shortest way on a hard board. Longer ones stay out. */
const HARD: Readonly<Record<Size, Range>> = { 2: [10, 11], 3: [4, 5] };
/** How many layers the way of a large hard cube turns at least. */
const HARD_LAYERS = 4;
/** The turns of a mix after which the small cube is as far away as any: an even
 * and an odd number, since each reaches only half of the cubes. */
const MIXED: Range = [40, 41];
/** How often a hard board is a small cube. */
const SMALL = 0.35;

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

const play = (cube: Cube, s: string, turns: readonly string[]): string =>
  turns.reduce((q, turn) => after(cube, q, turn), s);

/** For each of the 24 ways a whole cube can lie, where each place gets its
 * sticker from. */
function liesOf(cube: Cube): (readonly number[])[] {
  const wholes = ["x", "y", "z"].map((axis) =>
    [...cube.turns].flatMap(([turn, from]) =>
      turn.startsWith(axis) && turn.endsWith("+") ? [from] : [],
    ),
  );
  const first = cube.places.map((_, i) => i);
  const lies = new Map<string, readonly number[]>([[first.join(), first]]);
  // The loop also walks what it adds.
  for (const lie of lies.values())
    for (const layers of wholes) {
      const next = layers.reduce<readonly number[]>(
        (l, from) => from.map((i) => l[i]),
        lie,
      );
      lies.set(next.join(), next);
    }
  return [...lies.values()];
}

/** The stickers of a cube that lies so, each color named when it is first read. */
function read(s: string, lie: readonly number[]): string {
  const names = new Map<string, number>();
  let text = "";
  for (const i of lie) {
    const color = s[i];
    if (!names.has(color)) names.set(color, names.size);
    text += names.get(color);
  }
  return text;
}

/** On each side the stickers of its most common color, added up. */
function rightOf({ sideOf }: Cube, s: string): number {
  const counts = new Map<string, number>();
  for (const [i, side] of sideOf.entries()) {
    const name = `${side}${s[i]}`;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const best: number[] = [];
  for (const [name, count] of counts) {
    const side = Number(name[0]);
    best[side] = Math.max(best[side] ?? 0, count);
  }
  return best.reduce((a, b) => a + b);
}

/** The ways home found so far: a far one takes some 50 ms to find. */
const ways = new Map<string, readonly Turn[] | null>();
function homeOf(cube: Cube, s: string): readonly Turn[] | null {
  const old = ways.get(s);
  if (old !== undefined) return old;
  const way = wayHome(cube, s);
  ways.set(s, way);
  return way;
}
const lengthOf = (cube: Cube, s: string): number =>
  homeOf(cube, s)?.length ?? Number.POSITIVE_INFINITY;

/**
 * Whether always turning what puts the most stickers right leads home on a
 * shortest way, for `every` choice among equals or for `some`.
 */
function leadsHome(cube: Cube, s: string, which: "every" | "some"): boolean {
  const left = lengthOf(cube, s);
  if (left === 0) return true;
  const ends = [...cube.turns.keys()].map((turn) => after(cube, s, turn));
  const most = Math.max(...ends.map((q) => rightOf(cube, q)));
  return ends
    .filter((q) => rightOf(cube, q) === most)
    [which]((q) => lengthOf(cube, q) < left && leadsHome(cube, q, which));
}

function partsOf(data: FacesData) {
  const cube = cubeOf(data.size);
  let s = startOf(data);
  const way = homeOf(cube, s) ?? [];
  let notBetter = 0;
  for (const turn of way) {
    const next = after(cube, s, turn);
    if (rightOf(cube, next) <= rightOf(cube, s)) notBetter++;
    s = next;
  }
  return { way, "turns that put no more right": notBetter };
}

function effortOf(data: unknown): number {
  const level = data as FacesData;
  const { way, ...parts } = partsOf(level);
  const turns = way.length;
  if (direct(data)) return 100 * turns + (level.size === 3 ? 50 : 0);
  const choices = cubeOf(level.size).turns.size;
  // On the small cube half of the turns only turn the whole of it as well.
  const different = level.size === 3 ? choices : choices / 2;
  return Math.round(
    1000 +
      500 * turns * Math.log10(different) +
      50 * parts["turns that put no more right"],
  );
}

export const maker = (): Generator => {
  const lies = { 2: liesOf(cubeOf(2)), 3: liesOf(cubeOf(3)) };
  const same = (data: unknown): string => {
    const level = data as FacesData;
    const s = startOf(level);
    const texts = lies[level.size === 3 ? 3 : 2].map((lie) => read(s, lie));
    return `${level.size} ${texts.sort()[0]}`;
  };

  /** Every cube up to `LISTED` turns away once, with all its shortest mixes. */
  const listed = SIZES.flatMap((size) => {
    const found = new Map([[same({ size, mix: [] }), [[] as string[]]]]);
    let mixes: string[][] = [[]];
    for (let turns = 1; turns <= LISTED; turns++) {
      const longer = new Map<string, string[][]>();
      for (const mix of mixes)
        for (const turn of cubeOf(size).turns.keys()) {
          const more = [...mix, turn];
          const name = same({ size, mix: more });
          if (found.has(name)) continue;
          longer.set(name, [...(longer.get(name) ?? []), more]);
        }
      for (const [name, list] of longer) found.set(name, list);
      mixes = [...longer.values()].flat();
    }
    return [...found.values()].slice(1).map((list) => ({ size, list }));
  });
  const easy = listed.filter(({ size, list }) =>
    direct({ size, mix: list[0] }),
  );
  const medium = listed.filter(
    (one) =>
      !easy.includes(one) &&
      (one.size === 2 ||
        one.list[0].length < LISTED ||
        leadsHome(
          cubeOf(one.size),
          startOf({ size: one.size, mix: one.list[0] }),
          "every",
        )),
  );

  const hard = (next: () => number): FacesData | { no: string } => {
    const size = next() < SMALL ? 2 : 3;
    const cube = cubeOf(size);
    const names = [...cube.turns.keys()];
    const [least, most] = HARD[size];
    const length = between(next, size === 2 ? MIXED : HARD[size]);
    const mixed = Array.from({ length }, () => pick(next, names));
    const s = play(cube, cube.solved, mixed);
    const way = homeOf(cube, s);
    if (!way || way.length < least) return { no: "too short" };
    if (way.length > most) return { no: "too long" };
    if (size === 3) {
      const layers = new Set(way.map((turn) => turn.slice(0, 2)));
      if (layers.size < HARD_LAYERS) return { no: "too few layers" };
      if (![...layers].some((layer) => layer.endsWith("1")))
        return { no: "no middle layer" };
    }
    if (leadsHome(cube, s, "some")) return { no: "the best turns lead home" };
    return { size, mix: way.map(backOf).reverse() };
  };

  return {
    bands: { easy: 11, medium: 56, hard: 83 },
    make(next, aim) {
      const one = aim === "hard" ? null : pick(next, { easy, medium }[aim]);
      const data = one
        ? { size: one.size, mix: pick(next, one.list) }
        : hard(next);
      if ("no" in data) return data;
      const { way, ...parts } = partsOf(data);
      return {
        data,
        effort: effortOf(data),
        facts: { size: data.size, turns: way.length, ...parts },
      };
    },
    same,
    effortOf,
    pool: () => ({
      "easy boards": easy.length,
      "medium boards": medium.length,
      "of them 3x3x3 with three turns": medium.filter(
        ({ size, list }) => size === 3 && list[0].length === LISTED,
      ).length,
    }),
  };
};
