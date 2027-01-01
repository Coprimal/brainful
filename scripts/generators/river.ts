// Makes River Crossing puzzles from a list of all of them without names: how
// many can row, how many seats the boat has and which passengers can't be left
// together. The names are given afterwards, so that the pairs read naturally.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type RiverData } from "../../src/core/types/river.ts";
import {
  type Banks,
  besideBoat,
  everyone,
  KINDS,
  type Kind,
  MAX_BOAT,
  MAX_PAIRS,
  MIN_BOAT,
  row,
  START,
  sizeOf,
} from "../../src/core/types/river-sim.ts";
import { loadsOf } from "../../src/core/types/river-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Pair = [number, number];

/** A puzzle without names: the passengers are 0 to `passengers` - 1. */
type Bare = {
  rowers: number;
  passengers: number;
  boat: number;
  unsafe: Pair[];
};

const MOST_ROWERS = 3;
/** Beside the rowers, as many as on the largest hand-made level. */
const MOST_PASSENGERS = 6;

/** The ways across, by what one is like. */
type Way = {
  trips: number;
  /** The least trips back with more than one aboard, on a way that short. */
  back: number;
};

/** The shortest way across, or null; `alone`: only one ever comes back. */
function wayAcross(d: RiverData, alone = false): Way | null {
  let edge = new Map<number, { at: Banks; back: number }>([
    [0, { at: START, back: 0 }],
  ]);
  const seen = new Set([0]);
  for (let trips = 0; edge.size > 0; trips++) {
    const across = [...edge.values()].filter((n) => n.at.far === everyone(d));
    if (across.length > 0) {
      return { trips, back: Math.min(...across.map((n) => n.back)) };
    }
    const next: typeof edge = new Map();
    for (const { at, back } of edge.values()) {
      const seats = at.boat && alone ? 1 : d.boat;
      for (const trip of loadsOf(besideBoat(d, at), seats)) {
        const to = row(d, at, trip);
        if (typeof to === "string") continue;
        const key = to.far * 2 + to.boat;
        if (seen.has(key)) continue;
        const carried = back + (at.boat && sizeOf(trip) > 1 ? 1 : 0);
        const old = next.get(key);
        if (!old || old.back > carried)
          next.set(key, { at: to, back: carried });
      }
    }
    for (const key of next.keys()) seen.add(key);
    edge = next;
  }
  return null;
}

function effortOf(data: unknown): number {
  const d = data as RiverData;
  const way = wayAcross(d);
  if (!way) throw new Error("effortOf: a river that can't be crossed");
  return 100 * way.trips + 200 * way.back + 50 * d.unsafe.length;
}

/** The orders of 0 to n - 1. */
const orders = (n: number): number[][] =>
  n === 0
    ? [[]]
    : orders(n - 1).flatMap((order) =>
        Array.from({ length: n }, (_, at) => [
          ...order.slice(0, at),
          n - 1,
          ...order.slice(at),
        ]),
      );

/** The orders by their length, made when first asked for. */
const ORDERS: number[][][] = [];

/** The same text for two graphs that differ in the numbers of their dots. */
function graphKey(n: number, unsafe: readonly Pair[]): string {
  let least = "";
  ORDERS[n] ??= orders(n);
  for (const order of ORDERS[n]) {
    const text = unsafe
      .map(([a, b]) => {
        const [x, y] = [order[a], order[b]];
        return x < y ? `${x}${y}` : `${y}${x}`;
      })
      .sort()
      .join();
    if (least === "" || text < least) least = text;
  }
  return least;
}

/** Every graph on n passengers up to the names, with at most MAX_PAIRS pairs. */
function graphs(n: number): Pair[][] {
  const all: Pair[][] = [[]];
  let edge: Pair[][] = [[]];
  for (let size = 1; size <= MAX_PAIRS; size++) {
    const next = new Map<string, Pair[]>();
    for (const unsafe of edge) {
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          if (unsafe.some(([x, y]) => x === a && y === b)) continue;
          const more: Pair[] = [...unsafe, [a, b]];
          next.set(graphKey(n, more), more);
        }
      }
    }
    edge = [...next.values()];
    all.push(...edge);
  }
  return all;
}

/** The names of rowers and passengers, each in the order of `KINDS`. */
function named(
  { rowers, boat, unsafe }: Bare,
  rowing: readonly Kind[],
  carried: readonly Kind[],
): RiverData {
  const order = (a: Kind, b: Kind) => KINDS.indexOf(a) - KINDS.indexOf(b);
  return {
    who: [...rowing.slice(0, rowers), ...carried].sort(order),
    rowers: rowing.slice(0, rowers).sort(order),
    boat,
    unsafe: unsafe
      .map(([a, b]) => [carried[a], carried[b]].sort(order) as [Kind, Kind])
      .sort(([a, b], [c, d]) => order(a, c) || order(b, d)),
  };
}

/** The seats, the rowers and the graph; the names are forgotten. */
function same(data: unknown): string {
  const { who, rowers, boat, unsafe } = data as RiverData;
  const rest = who.filter((kind) => !rowers.includes(kind));
  const pairs = unsafe.map(
    ([a, b]) => [rest.indexOf(a), rest.indexOf(b)] as Pair,
  );
  return `${boat} ${rowers.length} ${rest.length} ${graphKey(rest.length, pairs)}`;
}

/** The pairs that read as they should: those of the hand-made levels, and the
 * wolf and the dog. */
const NATURAL: readonly (readonly [Kind, Kind])[] = [
  ["dog", "cat"],
  ["goat", "cabbage"],
  ["wolf", "goat"],
  ["wolf", "child"],
  ["wolf", "cat"],
  ["dog", "goat"],
  ["wolf", "dog"],
];

const natural = (a: Kind, b: Kind) =>
  NATURAL.some(([c, d]) => (a === c && b === d) || (a === d && b === c));

/** Every way to take `n` of the kinds in some order. */
const picks = (kinds: readonly Kind[], n: number): Kind[][] =>
  n === 0
    ? [[]]
    : kinds.flatMap((kind) =>
        picks(
          kinds.filter((other) => other !== kind),
          n - 1,
        ).map((rest) => [kind, ...rest]),
      );

/** The names of the passengers with the fewest odd pairs, those of the cabbage
 * counted first; of equal ones, one by the dice. */
function passengersOf(
  next: () => number,
  { passengers, unsafe }: Bare,
  kinds: readonly Kind[],
): Kind[] {
  let best: Kind[][] = [];
  let least = Number.POSITIVE_INFINITY;
  for (const names of picks(kinds, passengers)) {
    let odd = 0;
    for (const [a, b] of unsafe) {
      if (natural(names[a], names[b])) continue;
      const cabbage = names[a] === "cabbage" || names[b] === "cabbage";
      // One of the cabbage weighs more than all others together.
      odd += cabbage ? MAX_PAIRS + 1 : 1;
    }
    if (odd > least) continue;
    if (odd < least) best = [];
    least = odd;
    best.push(names);
  }
  return best[Math.floor(next() * best.length)];
}

/** The first of the kinds in their own order, to solve a puzzle without names. */
const plain = (bare: Bare): RiverData =>
  named(bare, KINDS, KINDS.slice(bare.rowers, bare.rowers + bare.passengers));

/** The band whose words in the size table the puzzle fits, if any. */
function bandOf(d: RiverData): Ranked | null {
  const way = wayAcross(d);
  if (!way) return null;
  const { trips, back } = way;
  const pairs = d.unsafe.length;
  const effort = effortOf(d);
  // Easy ends where medium begins: 5 trips with one pair at most. Without a
  // pair there is nothing to keep apart.
  if (trips >= 3 && pairs >= 1 && effort <= EASY_TOP) {
    return direct(d) ? "easy" : null;
  }
  if (trips >= 5 && trips <= 7 && back === 0 && pairs >= 2) {
    return effort > EASY_TOP && effort < HARD_FROM ? "medium" : null;
  }
  // No way at all gets by with a rower coming back alone.
  if (trips >= 7 && effort >= HARD_FROM && !wayAcross(d, true)) return "hard";
  return null;
}

/** The hand-made easy level: 5 trips and one pair. */
const EASY_TOP = 550;
/** Above 7 trips with 5 pairs and nobody taken back. */
const HARD_FROM = 1_000;

/** Every puzzle of each band, once. */
function listed(): Record<Ranked, Bare[]> {
  const pools: Record<Ranked, Bare[]> = { easy: [], medium: [], hard: [] };
  for (let n = 1; n <= MOST_PASSENGERS; n++) {
    for (const unsafe of graphs(n)) {
      for (let rowers = 1; rowers <= MOST_ROWERS; rowers++) {
        if (rowers + n > KINDS.length) break;
        for (let boat = MIN_BOAT; boat <= MAX_BOAT; boat++) {
          const bare = { rowers, passengers: n, boat, unsafe };
          const band = bandOf(plain(bare));
          if (band) pools[band].push(bare);
        }
      }
    }
  }
  return pools;
}

export function maker(): Generator {
  let pools: Record<Ranked, Bare[]> | undefined;
  return {
    make(next, aim) {
      pools ??= listed();
      const pool = pools[aim];
      const bare = pool[Math.floor(next() * pool.length)];
      // A man or a woman rows; the child only as the third.
      const rowing: Kind[] = [
        ...shuffler(next)<Kind>(["man", "woman"]),
        "child",
      ];
      // No adult waits to be carried: the other kinds are always enough.
      const rest = KINDS.filter(
        (kind) =>
          kind !== "man" &&
          kind !== "woman" &&
          !rowing.slice(0, bare.rowers).includes(kind),
      );
      const data = named(bare, rowing, passengersOf(next, bare, rest));
      const way = wayAcross(data) as Way;
      return {
        data,
        effort: effortOf(data),
        facts: {
          trips: way.trips,
          "trips taking someone back": way.back,
          "unsafe pairs": data.unsafe.length,
          passengers: bare.passengers,
          rowers: bare.rowers,
          seats: bare.boat,
        },
      };
    },
    same,
    effortOf,
    pool: () => {
      pools ??= listed();
      return {
        "easy puzzles": pools.easy.length,
        "medium puzzles": pools.medium.length,
        "hard puzzles": pools.hard.length,
      };
    },
  };
}
