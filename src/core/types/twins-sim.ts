import {
  type Allowed,
  type Boxed,
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomData,
  type RoomGame,
  roomProblem,
  topOf,
} from "../room.ts";

// The rules of Twins, without zod so that the client shares them.
//
// One press moves every walker the same way. Each goes by itself: level, one
// step up, or down from any height; who can't stays where it is. A walker is
// one step high, and another may stand on its head. The front one goes first,
// so two in a row keep their distance; of two on top of each other the lower
// one does, and carries the other along. Won when a walker stands on the floor
// of every flag; any of them may take any flag.

export const MIN_WALKERS = 2;
export const MAX_WALKERS = 3;

const ALLOWED: Allowed = {
  S: [MIN_WALKERS, MAX_WALKERS],
  F: [MIN_WALKERS, MAX_WALKERS],
};

export type Dir = (typeof DIRS)[number];

/** A walker is a box one step high: its cell, and the height of its feet. */
export type Walker = Boxed;

/** `starts`, `flags`: their cells. */
export type Stage = Room & { starts: number[]; flags: number[] };

/** Always in the order of `starts`: each stays who it is. */
export type State = { walkers: readonly Walker[] };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const cells = [...(data as RoomData).items.join("")];
  const count = (c: string) => cells.filter((x) => x === c).length;
  return count("S") === count("F") ? undefined : "flag-count";
}

/** A room with its walkers and flags (a guide's need not be a level). */
export function stageOf(room: Room): Stage {
  const all = (c: string) => room.items.flatMap((x, i) => (x === c ? [i] : []));
  return { ...room, starts: all("S"), flags: all("F") };
}

export function parseStage(data: unknown): Stage | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  return room && stageOf(room);
}

/** The walker whose head `one` stands on, or undefined on the floor. */
export const below = (
  walkers: readonly Walker[],
  one: Walker,
): Walker | undefined =>
  walkers.find((o) => o.cell === one.cell && o.z + 1 === one.z);

/** Which flags have a walker on their floor. */
export const taken = (
  { ground, flags }: Pick<Stage, "ground" | "flags">,
  { walkers }: State,
): number[] =>
  flags.filter((f) => walkers.some((o) => o.cell === f && o.z === ground[f]));

/** How far along the way `dir` a cell lies. */
const along = ({ w }: Pick<Room, "w">, cell: number, dir: Dir): number => {
  const [x, y] = [cell % w, Math.floor(cell / w)];
  return { U: -y, D: y, L: -x, R: x }[dir];
};

/**
 * One press. `went`: who moved. `isClimb`: one got onto a head it did not
 * stand on before; being carried is none.
 */
export function press(
  room: Pick<Room, "w" | "h" | "ground">,
  walkers: readonly Walker[],
  dir: Dir,
): { walkers: Walker[]; went: boolean[]; isClimb: boolean } {
  const now = [...walkers];
  const went = walkers.map(() => false);
  let isClimb = false;
  const order = [...walkers.keys()].sort((i, j) => {
    const [a, b] = [walkers[i] as Walker, walkers[j] as Walker];
    return along(room, b.cell, dir) - along(room, a.cell, dir) || a.z - b.z;
  });
  for (const i of order) {
    const one = walkers[i] as Walker;
    const cell = beside(room, one.cell, dir);
    if (cell < 0) continue;
    const z = topOf(room, now, cell);
    if (!canWalk(one.z, z)) continue;
    const next = { cell, z };
    const [had, has] = [below(walkers, one), below(now, next)];
    // The same walker under it as before: it was carried.
    if (has && now.indexOf(has) !== (had ? walkers.indexOf(had) : -1))
      isClimb = true;
    now[i] = next;
    went[i] = true;
  }
  return { walkers: now, went, isClimb };
}

export function gameOf(stage: Stage): RoomGame<State> {
  const { starts, flags, ground } = stage;
  return {
    start: {
      walkers: starts.map((cell) => ({ cell, z: ground[cell] ?? 0 })),
    },
    // Who is who does not matter for what can happen next.
    key: (s) =>
      s.walkers
        .map((o) => o.cell * 8 + o.z)
        .sort((a, b) => a - b)
        .join(),
    moves: (s) =>
      DIRS.flatMap((letter): Move<State>[] => {
        const p = press(stage, s.walkers, letter);
        return p.went.includes(true)
          ? [{ letter, state: { walkers: p.walkers }, isUse: p.isClimb }]
          : [];
      }),
    isWon: (s) => taken(stage, s).length === flags.length,
  };
}
