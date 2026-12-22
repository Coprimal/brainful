import type { VerifyResult } from "./common.ts";

// The river rules (River Crossing) without zod: the level guard, one trip and
// the check, for both `river.ts` and the client's view. Everyone starts on the
// near bank with the boat. Each trip takes the ones in the boat to the other
// bank; one of them must be a rower. No bank may ever hold both of an unsafe
// pair without a rower. Solved when everyone is on the far bank.

/** Who can be in a level: the client draws and names each of them. */
export const KINDS = [
  "man",
  "woman",
  "child",
  "wolf",
  "dog",
  "cat",
  "goat",
  "cabbage",
] as const;
export type Kind = (typeof KINDS)[number];

export const MIN_WHO = 2;
export const MIN_BOAT = 2;
export const MAX_BOAT = 4;
export const MAX_PAIRS = 8;
export const MAX_TRIPS = 200;

export type RiverData = {
  who: Kind[];
  /** The ones who can row. */
  rowers: Kind[];
  /** The boat's seats, the rower's included. */
  boat: number;
  /** Pairs that can't be left together without a rower. */
  unsafe: [Kind, Kind][];
};

/** Places in `who`, as bits. */
export type Group = number;
/** Who is on the far bank, and which bank the boat is at (1: the far one). */
export type Banks = { far: Group; boat: 0 | 1 };
export const START: Banks = { far: 0, boat: 0 };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Why `data` is no playable level, or null when it is. Cheap: no search. */
export function levelProblem(data: unknown): string | null {
  if (!isRecord(data)) return "not-an-object";
  const { who, rowers, boat, unsafe } = data;
  if (
    !Array.isArray(who) ||
    who.length < MIN_WHO ||
    who.length > KINDS.length ||
    new Set(who).size !== who.length ||
    !who.every((k) => KINDS.includes(k))
  )
    return "bad-who";
  if (
    !Array.isArray(rowers) ||
    rowers.length < 1 ||
    new Set(rowers).size !== rowers.length ||
    !rowers.every((k) => who.includes(k))
  )
    return "bad-rowers";
  if (
    typeof boat !== "number" ||
    !Number.isInteger(boat) ||
    boat < MIN_BOAT ||
    boat > MAX_BOAT
  )
    return "bad-boat";
  if (!Array.isArray(unsafe) || unsafe.length > MAX_PAIRS) return "bad-pairs";
  const seen = new Set<string>();
  for (const pair of unsafe) {
    if (!Array.isArray(pair) || pair.length !== 2) return "bad-pairs";
    // A rower in a pair is always there to watch it.
    if (!pair.every((k) => who.includes(k) && !rowers.includes(k)))
      return "bad-pairs";
    if (pair[0] === pair[1]) return "bad-pairs";
    seen.add([...pair].sort().join());
  }
  return seen.size === unsafe.length ? null : "bad-pairs";
}

export const groupOf = (d: RiverData, kinds: readonly Kind[]): Group =>
  kinds.reduce((g, k) => g | (1 << d.who.indexOf(k)), 0);
export const everyone = (d: RiverData): Group => (1 << d.who.length) - 1;
/** The ones on the bank the boat is at. */
export const besideBoat = (d: RiverData, { far, boat }: Banks): Group =>
  boat ? far : everyone(d) & ~far;

export const sizeOf = (g: Group): number => {
  let n = 0;
  for (let rest = g; rest; rest &= rest - 1) n++;
  return n;
};

/** The unsafe pairs in a group that has no rower. */
export function brokenPairs(d: RiverData, g: Group): [Kind, Kind][] {
  if (g & groupOf(d, d.rowers)) return [];
  return d.unsafe.filter((pair) => {
    const both = groupOf(d, pair);
    return (g & both) === both;
  });
}

export type Refusal = "empty" | "full" | "not-here" | "no-rower" | "unsafe";

/** One trip: the banks after it, or why it can't be made. */
export function row(d: RiverData, at: Banks, trip: Group): Banks | Refusal {
  if (trip === 0) return "empty";
  if (sizeOf(trip) > d.boat) return "full";
  const here = besideBoat(d, at);
  if (trip & ~here) return "not-here";
  if (!(trip & groupOf(d, d.rowers))) return "no-rower";
  // The boat brings a rower, so only the bank it leaves can go wrong.
  if (brokenPairs(d, here & ~trip).length > 0) return "unsafe";
  return { far: at.far ^ trip, boat: at.boat ? 0 : 1 };
}

/** The submission's rules: every trip can be made, and all get across. */
export function check(
  d: RiverData,
  trips: readonly (readonly Kind[])[],
): VerifyResult {
  if (trips.length > MAX_TRIPS) return { ok: false, reason: "too-many-trips" };
  let at = START;
  for (const trip of trips) {
    if (new Set(trip).size !== trip.length)
      return { ok: false, reason: "twice-in-boat" };
    if (!trip.every((k) => d.who.includes(k)))
      return { ok: false, reason: "not-here" };
    const next = row(d, at, groupOf(d, trip));
    if (typeof next === "string") return { ok: false, reason: next };
    at = next;
  }
  return at.far === everyone(d)
    ? { ok: true }
    : { ok: false, reason: "not-across" };
}
