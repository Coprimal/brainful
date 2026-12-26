import type { VerifyResult } from "./common.ts";

// The rules of the "pin" type (Pull the Pin) without zod, for pin.ts and the
// client view. Rooms stand on a lattice, the ground is under the last row, and
// pins hold the rooms shut. A pull lets what lies in its room fall, as far as
// open ways lead, and settles at once. All that is in one room touches: water
// and fire go one for one, then fire burns the acorn, then the acorn takes the
// gems. With all gems it has to get into the basket.

export const COLS = 3;
export const MIN_ROWS = 3;
export const MAX_ROWS = 4;
export const MAX_PINS = 10;
const MAX_GEMS = 3;
/** Gems and fires together. */
const MAX_SOLIDS = 6;
const MAX_WATER = 3;

export type PinData = {
  /** By row: `.` nothing, `a` the acorn, `g` a gem, `w` water, `f` fire. */
  things: string[];
  /** By row: `.` no room, `d` a floor pin, `l` `r` a side pin, `L` `R` both. */
  pins: string[];
  /** The basket's column on the ground. */
  basket: number;
};

export type Side = "d" | "l" | "r";
export type Room = { col: number; row: number };
export type Pin = {
  /** The room it holds shut. */
  room: number;
  side: Side;
  /** The room its way leads to; null: the ground. */
  to: number | null;
  /** The column its way leads to. */
  col: number;
};
/** A level's rooms and pins, both in reading order, a floor pin before a side pin. */
export type Board = {
  rooms: Room[];
  pins: Pin[];
  basket: number;
  start: State;
};

/**
 * `burnt`: the acorn; `basket`: fire fell into it; `gone`: the acorn fell
 * beside it; `short`: the acorn is in it, but a gem is missing.
 */
export type Outcome = "play" | "solved" | "burnt" | "basket" | "gone" | "short";
export type State = {
  /** By room: what lies in it, as letters in the order a, f, g, w. */
  readonly rooms: readonly string[];
  /** By pin: whether it is still in. */
  readonly pins: readonly boolean[];
  /** Gems not taken yet. One that fell beside the basket stays missing. */
  readonly gems: number;
  readonly out: Outcome;
};

/** One fall, from a room to the next one or to the ground. */
export type Step = {
  /** The pin whose way it takes. */
  pin: number;
  from: number;
  /** The room it falls into; null: the ground, in column `col`. */
  to: number | null;
  col: number;
  /** All that falls, as letters. */
  moved: string;
  /** How many fires are put out where it lands, each by one water. */
  putOut: number;
  /** How many gems the acorn takes there, or fall into the basket. */
  taken: number;
  /** Whether the acorn burns there. */
  burnt: boolean;
};

const SIDES: Record<string, readonly Side[]> = {
  d: ["d"],
  l: ["l"],
  r: ["r"],
  L: ["d", "l"],
  R: ["d", "r"],
};
const SHIFT = { d: 0, l: -1, r: 1 };

export const count = (things: string, thing: string): number =>
  things.split(thing).length - 1;

export function boardOf({ things, pins, basket }: PinData): Board {
  const rooms = pins.flatMap((line, row) =>
    [...line].flatMap((c, col) => (c === "." ? [] : [{ col, row }])),
  );
  const ways = rooms.flatMap((r, room) =>
    SIDES[pins[r.row][r.col]].map((side): Pin => {
      const col = r.col + SHIFT[side];
      const to = rooms.findIndex((o) => o.col === col && o.row === r.row + 1);
      return { room, side, to: to < 0 ? null : to, col };
    }),
  );
  const start: State = {
    rooms: rooms.map((r) => things[r.row][r.col].replace(".", "")),
    pins: ways.map(() => true),
    gems: count(things.join(""), "g"),
    out: "play",
  };
  return { rooms, pins: ways, basket, start };
}

/**
 * Pulls a pin: the state once all lies still and the falls that lead there,
 * none when the room is empty. Null when the pin is out or the game is over.
 * Only what lay in the pin's room moves: a room with an open way is empty.
 */
export function pull(
  b: Board,
  s: State,
  pin: number,
): { state: State; steps: Step[] } | null {
  if (s.out !== "play" || !s.pins[pin]) return null;
  const pins = s.pins.map((isIn, i) => isIn && i !== pin);
  const rooms = [...s.rooms];
  const steps: Step[] = [];
  let { gems } = s;
  let out: Outcome = s.out;
  let from: number | null = b.pins[pin].room;
  while (from !== null && out === "play") {
    const room: number = from;
    const moved = rooms[room];
    // With both ways open the floor pin comes first.
    const open = b.pins.findIndex((p, i) => p.room === room && !pins[i]);
    if (!moved || open < 0) break;
    const { to, col } = b.pins[open];
    rooms[room] = "";
    const step = { pin: open, from, to, col, moved };
    if (to !== null) {
      const { left, ...met } = meet(moved + rooms[to]);
      rooms[to] = left;
      gems -= met.taken;
      if (met.burnt) out = "burnt";
      steps.push({ ...step, ...met });
    } else {
      const home = col === b.basket;
      const burns = home && moved.includes("f");
      const taken = home && !burns ? count(moved, "g") : 0;
      gems -= taken;
      if (burns) out = "basket";
      else if (moved.includes("a"))
        out = !home ? "gone" : gems > 0 ? "short" : "solved";
      steps.push({ ...step, putOut: 0, taken, burnt: false });
    }
    from = to;
  }
  return { state: { rooms, pins, gems, out }, steps };
}

/** What happens to all that is in one room, and what is left of it. */
function meet(all: string) {
  const putOut = Math.min(count(all, "w"), count(all, "f"));
  const fires = count(all, "f") - putOut;
  const hasAcorn = all.includes("a");
  const burnt = hasAcorn && fires > 0;
  const taken = hasAcorn && !burnt ? count(all, "g") : 0;
  const left =
    (hasAcorn ? "a" : "") +
    "f".repeat(fires) +
    "g".repeat(count(all, "g") - taken) +
    "w".repeat(count(all, "w") - putOut);
  return { left, putOut, taken, burnt };
}

/** The submission's rules: every pin can be pulled, and the last pull wins. */
export function check(d: PinData, pulls: readonly number[]): VerifyResult {
  const b = boardOf(d);
  let s = b.start;
  for (const pin of pulls) {
    const next = pull(b, s, pin);
    if (!next) return { ok: false, reason: "refused" };
    s = next.state;
  }
  if (s.out === "solved") return { ok: true };
  return { ok: false, reason: s.out === "play" ? "not-solved" : s.out };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isGrid = (v: unknown, line: RegExp): v is string[] =>
  Array.isArray(v) &&
  v.length >= MIN_ROWS &&
  v.length <= MAX_ROWS &&
  v.every((s) => typeof s === "string" && line.test(s));

/** Why `data` is no playable level, or null when it is. Cheap: no search. */
export function levelProblem(data: unknown): string | null {
  if (!isRecord(data)) return "not-an-object";
  const { things, pins, basket } = data;
  if (!isGrid(things, /^[.agwf]{3}$/)) return "bad-things";
  if (!isGrid(pins, /^[.dlrLR]{3}$/) || pins.length !== things.length)
    return "bad-pins";
  if (basket !== 0 && basket !== 1 && basket !== 2) return "bad-basket";

  const all = things.join("");
  const rooms = pins.join("");
  if ([...all].some((c, i) => c !== "." && rooms[i] === "."))
    return "thing-without-room";
  const gems = count(all, "g");
  if (count(all, "a") !== 1) return "not-one-acorn";
  if (gems < 1 || gems > MAX_GEMS) return "bad-gems";
  if (gems + count(all, "f") > MAX_SOLIDS) return "too-many-things";
  if (count(all, "w") > MAX_WATER) return "too-much-water";

  const b = boardOf({ things, pins, basket });
  if (b.pins.length > MAX_PINS) return "too-many-pins";
  for (const { room, to, col } of b.pins)
    if (
      col < 0 ||
      col >= COLS ||
      (to === null && b.rooms[room].row < pins.length - 1)
    )
      return "pin-to-nowhere";
  if (pins.some((line) => /[rR][lL]/.test(line))) return "crossing-ways";
  if (b.start.rooms.some((has, i) => !has && !b.pins.some((p) => p.to === i)))
    return "useless-room";
  return null;
}
