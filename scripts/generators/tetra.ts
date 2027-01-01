// Makes boards of Color Pyramid. Few pyramids are up to three turns away once it
// may stand as it likes, so all easy and medium ones are listed and picked from;
// the hard ones are mixed at random.
import { after, backOf } from "../../src/core/layers.ts";
import { direct, rightOf } from "../../src/core/types/tetra.ts";
import {
  CORNERS,
  PLACES,
  PYRAMID,
  startOf,
  type TetraData,
  wayHome,
} from "../../src/core/types/tetra-sim.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

/** The most turns to a pyramid that is listed. */
const LISTED = 3;

/** The rows on the shortest way of a hard board. Longer ones stay out. */
const HARD_ROWS: Range = [4, 8];
const HARD_TIPS: Range = [0, 2];

const NAMES = [...PYRAMID.turns.keys()];
const ROWS = NAMES.filter((turn) => turn[1] === "r");

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

const play = (s: string, turns: readonly string[]): string =>
  turns.reduce((q, turn) => after(PYRAMID, q, turn), s);

/** For each of the 12 ways a whole pyramid can stand, where each place gets its
 * sticker from. */
function liesOf(): (readonly number[])[] {
  const first = PLACES.map((_, i) => i);
  const lies = new Map<string, readonly number[]>([[first.join(), first]]);
  // The loop also walks what it adds.
  for (const lie of lies.values())
    for (const corner of CORNERS) {
      const next = [`${corner}r+`, `${corner}b+`]
        .map((turn) => PYRAMID.turns.get(turn) ?? [])
        .reduce<readonly number[]>((l, from) => from.map((i) => l[i]), lie);
      lies.set(next.join(), next);
    }
  return [...lies.values()];
}

/** The stickers of a pyramid that stands so, each color named when it is first
 * read. */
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

function partsOf(data: TetraData) {
  let s = startOf(data);
  const way = wayHome(s);
  let notBetter = 0;
  for (const turn of way) {
    const next = after(PYRAMID, s, turn);
    if (rightOf(next) <= rightOf(s)) notBetter++;
    s = next;
  }
  const tips = way.filter((turn) => turn[1] === "t").length;
  return {
    rows: way.length - tips,
    tips,
    "turns that put no more right": notBetter,
  };
}

function effortOf(data: unknown): number {
  const { rows, tips, ...parts } = partsOf(data as TetraData);
  if (direct(data)) return 100 * (rows + tips);
  return Math.round(
    1000 +
      700 * rows * Math.log10(ROWS.length) +
      100 * tips +
      50 * parts["turns that put no more right"],
  );
}

/** A hard board: rows turned at random, then some tips. */
function hard(next: () => number): TetraData | { no: string } {
  const rows = Array.from({ length: between(next, HARD_ROWS) }, () =>
    pick(next, ROWS),
  );
  const corners = [...CORNERS];
  const tips = Array.from({ length: between(next, HARD_TIPS) }, () => {
    const [corner] = corners.splice(Math.floor(next() * corners.length), 1);
    return `${corner}t${pick(next, ["+", "-"])}`;
  });
  const way = wayHome(play(PYRAMID.solved, [...rows, ...tips]));
  if (way.filter((turn) => turn[1] === "r").length < HARD_ROWS[0])
    return { no: "too short" };
  return { mix: way.map(backOf).reverse() };
}

export const maker = (): Generator => {
  const lies = liesOf();
  const same = (data: unknown): string => {
    const s = startOf(data as TetraData);
    return lies.map((lie) => read(s, lie)).sort()[0];
  };

  /** Every pyramid up to `LISTED` turns away once, with all its shortest mixes. */
  const found = new Map([[same({ mix: [] }), [[] as string[]]]]);
  let mixes: string[][] = [[]];
  for (let turns = 1; turns <= LISTED; turns++) {
    const longer = new Map<string, string[][]>();
    for (const mix of mixes)
      for (const turn of NAMES) {
        const more = [...mix, turn];
        const name = same({ mix: more });
        if (found.has(name)) continue;
        longer.set(name, [...(longer.get(name) ?? []), more]);
      }
    for (const [name, list] of longer) found.set(name, list);
    mixes = [...longer.values()].flat();
  }
  const listed = [...found.values()].slice(1);
  const easy = listed.filter(([mix]) => direct({ mix }));
  // Three turns leave room for one tip beside two rows, and none beside three.
  const medium = listed.filter(
    (list) => !easy.includes(list) && partsOf({ mix: list[0] }).rows >= 2,
  );

  return {
    bands: { easy: 34, medium: 59, hard: 107 },
    make(next, aim) {
      const data =
        aim === "hard"
          ? hard(next)
          : { mix: pick(next, pick(next, { easy, medium }[aim])) };
      if ("no" in data) return data;
      return { data, effort: effortOf(data), facts: partsOf(data) };
    },
    same,
    effortOf,
    pool: () => ({
      "easy boards": easy.length,
      "medium boards": medium.length,
    }),
  };
};
