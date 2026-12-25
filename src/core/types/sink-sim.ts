import {
  type Allowed,
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomData,
  type RoomGame,
  roomProblem,
} from "../room.ts";

// The rules of Soft Ground, without zod so that the client shares them.
//
// One walks level, one step up, or down from any height. A soft cell sinks one
// step each time one leaves it, down to 0 at most; the others never move. A gem
// is taken by standing on it. Won on the flag with every gem.

export const MAX_GEMS = 3;
export const MAX_SOFT = 8;

const ALLOWED: Allowed = { G: [1, MAX_GEMS] };

/** `soft`: `#` where the ground gives way, `.` elsewhere. */
export type SinkData = RoomData & { soft: string[] };

/** `soft`: the cells that give way; `gems`: their cells. */
export type Ground = Room & { soft: number[]; gems: number[] };

/**
 * `high`: how high each cell is now; `left`: the cells of the gems not taken
 * yet.
 */
export type State = {
  at: number;
  high: readonly number[];
  left: readonly number[];
};

/** Why a level's data is not valid, or undefined when it is. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { ground, items, soft } = data as RoomData & { soft: unknown };
  const w = (ground[0] as string).length;
  if (
    !Array.isArray(soft) ||
    soft.length !== ground.length ||
    !soft.every((r) => typeof r === "string" && r.length === w)
  )
    return "size";
  const cells = [...soft.join("")];
  if (!cells.every((c) => c === "." || c === "#")) return "bad-character";
  const [high, all] = [[...ground.join("")], [...items.join("")]];
  const n = cells.filter((c) => c === "#").length;
  if (n < 1) return "too-few-soft";
  if (n > MAX_SOFT) return "too-many-soft";
  // At the bottom it could not sink, and a top never carries two signs.
  if (cells.some((c, i) => c === "#" && high[i] === "0")) return "soft-is-flat";
  if (cells.some((c, i) => c === "#" && all[i] !== ".")) return "soft-is-taken";
  return undefined;
}

export function parseGround(data: unknown): Ground | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  if (!room) return null;
  const where = (cells: readonly string[], sign: string) =>
    cells.flatMap((c, i) => (c === sign ? [i] : []));
  return {
    ...room,
    soft: where([...(data as SinkData).soft.join("")], "#"),
    gems: where(room.items, "G"),
  };
}

/** The heights once `cell` is left. */
const worn = (
  { soft }: Pick<Ground, "soft">,
  high: readonly number[],
  cell: number,
): readonly number[] =>
  soft.includes(cell)
    ? high.map((z, i) => (i === cell ? Math.max(0, z - 1) : z))
    : high;

/** The game; `isSoft: false`: nothing sinks, for `idle`. */
export function gameOf(room: Ground, isSoft = true): RoomGame<State> {
  return {
    start: { at: room.start, high: room.ground, left: room.gems },
    key: ({ at, high, left }) =>
      `${at} ${room.soft.map((i) => high[i]).join("")} ${left.join()}`,
    moves: ({ at, high, left }) =>
      DIRS.flatMap((letter): Move<State>[] => {
        const to = beside(room, at, letter);
        if (to < 0 || !canWalk(high[at] ?? 0, high[to] ?? 0)) return [];
        const next = isSoft ? worn(room, high, at) : high;
        const isGoal = left.includes(to);
        return [
          {
            letter,
            state: {
              at: to,
              high: next,
              left: isGoal ? left.filter((i) => i !== to) : left,
            },
            isUse: next[at] !== high[at],
            isGoal,
          },
        ];
      }),
    isWon: ({ at, left }) => at === room.flag && left.length === 0,
  };
}
