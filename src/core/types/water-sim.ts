import {
  type Allowed,
  beside,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomData,
  type RoomGame,
  roomProblem,
} from "../room.ts";

// The rules of Water Level, without zod so that the client shares them.
//
// Where the floor lies under the water one swims on it, else one walks on the
// floor. A move goes to a neighbor cell that is as high or lower, never up. `T`
// on a valve sets the water to its number; when it rises over the valve it lifts
// the walker with it. Valves, gems and the flag work only when dry, that is when
// the water is no higher than their floor. A gem is taken by standing on it. Won
// on the flag with every gem.

export const VALVES = ["0", "1", "2"] as const;
/** The highest water. */
export const MAX_WATER = 2;
export const MAX_VALVES = 4;
export const MAX_GEMS = 4;
export const TURN = "T";

const ALLOWED: Allowed = {
  G: [1, MAX_GEMS],
  ...Object.fromEntries(VALVES.map((v) => [v, [0, MAX_VALVES] as const])),
};

export type WaterData = RoomData & { water: number };

/** `gems`: their cells; `water`: how high it stands at the start. */
export type Pool = Room & { gems: number[]; water: number };

/** `left`: the cells of the gems not taken yet. */
export type State = { at: number; water: number; left: readonly number[] };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { items, ground, water } = data as WaterData;
  if (!Number.isInteger(water) || water < 0 || water > MAX_WATER) {
    return "bad-water";
  }
  const valves = [...items.join("")].filter((c) => valveOf(c) !== null);
  if (valves.length < 1) return "too-few-valves";
  if (valves.length > MAX_VALVES) return "too-many-valves";
  const start = items.join("").indexOf("S");
  if (Number([...ground.join("")][start]) < water) return "start-under-water";
  return undefined;
}

/** The number on a valve, or null for anything else. */
export const valveOf = (item: string | undefined): number | null =>
  VALVES.some((v) => v === item) ? Number(item) : null;

export function parsePool(data: unknown): Pool | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  if (!room) return null;
  const gems = room.items.flatMap((c, i) => (c === "G" ? [i] : []));
  return { ...room, gems, water: (data as WaterData).water };
}

const floorOf = (pool: Pool, cell: number) => pool.ground[cell] ?? 0;

/** Whether the water at height `water` leaves `cell` dry. */
export const isDry = (pool: Pool, cell: number, water: number): boolean =>
  floorOf(pool, cell) >= water;

/** How high one stands or swims on `cell`. */
export const heightOf = (pool: Pool, cell: number, water: number): number =>
  Math.max(floorOf(pool, cell), water);

/** The dry valve under the walker that would change the water, or null. */
export function turnable(pool: Pool, { at, water }: State): number | null {
  const to = valveOf(pool.items[at]);
  return to !== null && to !== water && isDry(pool, at, water) ? to : null;
}

/** Takes the gem it stands on. */
const take = (pool: Pool, s: State): State =>
  s.left.includes(s.at) && isDry(pool, s.at, s.water)
    ? { ...s, left: s.left.filter((g) => g !== s.at) }
    : s;

/** The game; `hasValves: false` leaves them out, for `idle`. */
export function gameOf(pool: Pool, hasValves = true): RoomGame<State> {
  const { start, water, gems } = pool;
  return {
    start: { at: start, water, left: gems },
    key: (s) => `${s.at} ${s.water} ${s.left.join()}`,
    moves: (s) => {
      const from = heightOf(pool, s.at, s.water);
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const to = beside(pool, s.at, letter);
        if (to < 0 || heightOf(pool, to, s.water) > from) continue;
        const state = take(pool, { ...s, at: to });
        const isGoal = state.left.length < s.left.length;
        all.push({ letter, state, isUse: false, isGoal });
      }
      const level = hasValves ? turnable(pool, s) : null;
      if (level !== null) {
        all.push({ letter: TURN, state: { ...s, water: level }, isUse: true });
      }
      return all;
    },
    isWon: (s) =>
      s.at === pool.flag && s.left.length === 0 && isDry(pool, s.at, s.water),
  };
}
