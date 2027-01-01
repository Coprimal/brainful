// A frozen list of levels for picks-digest.test.ts and scale-equal.test.ts.
// Never edit it: every line here is part of what those two tests pin.
//
// It takes nothing from the site but the shape of an entry: no live level, no
// registry, not even the site's own `random`, so that no change there can move
// it. The type names are its own too, and no real type may ever have one.
import type { Difficulty, LevelEntry } from "../../src/core/level.ts";

/** An entry, and the effort that only the levels made by hand still bring. */
export type FrozenLevel = LevelEntry & { effort?: number };

/** Numbers in [0, 1), the same ones for the same seed (mulberry32). */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** `hour` o'clock UTC on day `n` of the list, in milliseconds. */
export const timeOf = (n: number, hour = 0): number =>
  Date.UTC(2027, 0, 13 + n, hour);

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Day `n` of the list. Day 0, when the first levels were added, is a Wednesday
 * in the middle of a month: its week and its month start with no level at all.
 */
export const dayAt = (n: number): string => dayOf(timeOf(n));

/** The first letter of a type's ids made by hand -> the type. */
const TYPE_OF: Readonly<Record<string, string>> = {
  a: "frozen-ant",
  b: "frozen-bee",
  c: "frozen-cat",
  d: "frozen-dog",
  m: "frozen-elk",
  s: "frozen-fox",
  t: "frozen-gnu",
  w: "frozen-hen",
  z: "frozen-owl", // one level in all
};
export const TYPES: readonly string[] = Object.values(TYPE_OF);

const BAND_OF: Readonly<Record<string, Difficulty>> = {
  e: "easy",
  m: "medium",
  h: "hard",
  x: "superhard",
};

// Day -> the levels made by hand that came out on it. None is hard on day 0,
// and the batch of day 2 is in the same week.
const BY_HAND: readonly (readonly [number, string])[] = [
  [0, "a-e01 a-m01 a-x01 w-e01 w-m01"],
  [2, "b-e01 b-m01 b-h01 s-e01 s-m01 s-h01"],
  [5, "a-h01 w-h01 c-e01 c-m01 c-h01 t-e01 t-m01 t-h01"], // a Monday
  [6, "d-e01 d-m01 d-h01 m-e01 m-m01 m-h01 m-x01"],
  [13, "a-e02 a-m02 a-h02 s-e02 s-m02 s-h02 z-m01"],
  [19, "b-e02 b-m02 b-h02 w-e02 w-m02 w-h02"], // the first of a month
  [27, "c-e02 c-m02 c-h02 t-e02 t-m02 t-h02 d-e02 d-m02 d-h02"],
];

/** How many generated levels a type has. */
const GENERATED = 24;
const BANDS = ["easy", "medium", "hard", "medium", "hard"] as const;

function build(): FrozenLevel[] {
  const next = seeded(20270113);
  const upTo = (n: number) => Math.floor(next() * n);

  const made = BY_HAND.flatMap(([n, ids]) =>
    ids.split(" ").map((id): FrozenLevel => {
      const difficulty = BAND_OF[id[2]];
      return {
        id,
        type: TYPE_OF[id[0]],
        no: Number(id.slice(3)),
        difficulty,
        added: dayAt(n),
        // Few values, so that some levels of a type share one. The second
        // ones have none and go by their band.
        ...(id.endsWith("1") ? { effort: 10 * (1 + upTo(4)) } : {}),
        ...(difficulty === "hard" ? { timeLimit: 120 } : {}),
      };
    }),
  );

  const generated = TYPES.slice(0, -1).flatMap((type, t) =>
    Array.from({ length: GENERATED }, (_, i): FrozenLevel => {
      const superhard = t % 3 === 0 && i % 8 === 5;
      const difficulty = superhard ? "superhard" : BANDS[i % BANDS.length];
      // A third come out on a Monday and a third on the first of a month: the
      // week or month that starts on that day must not see them yet.
      const added = [
        dayAt(7 + upTo(720)),
        dayAt(5 + 7 * upTo(103)),
        dayOf(Date.UTC(2027, 1 + upTo(23), 1)),
      ][i % 3];
      return {
        id: `gen-${type}-${String(i + 1).padStart(4, "0")}`,
        type,
        no: 101 + i,
        difficulty,
        added,
        guess: (upTo(3001) - 1500) / 1000,
        effort: 1 + upTo(60),
        ...(difficulty === "hard" && t % 2 === 0 ? { timeLimit: 90 } : {}),
      };
    }),
  );
  return [...made, ...generated];
}

/**
 * The list, in the order the server holds one: made by hand first, then the
 * generated ones. By id, the generated ones are in the middle.
 */
export const LEVELS: readonly FrozenLevel[] = build();
