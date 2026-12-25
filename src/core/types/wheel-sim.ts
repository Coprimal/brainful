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
  WELL,
} from "../room.ts";

// The rules of Turntable, without zod so that the client shares them.
//
// One walks level, one step up, or down from any height. A turntable is a cross
// in a square of 3x3 cells: a middle and up to four arms, each as high as it is;
// where it has no arm, and in its corners, there is no floor. A digit turns that
// turntable a quarter clockwise as seen from above, from wherever the walker is;
// who stands on it goes round with it. A gem is taken by standing on it. Won on
// the flag with every gem.

export const MAX_GEMS = 2;
export const MAX_WHEELS = 2;
export const MAX_HIGH = 3;
/** The highest middle. */
export const MAX_MIDDLE = 2;

const ALLOWED: Allowed = { G: [0, MAX_GEMS] };

/**
 * `x`, `y`: its middle; `middle`: how high that is; `arms`: the heights of the
 * arms at the start, to the north (row 0), east, south and west, `-` for none.
 */
export type WheelPart = { x: number; y: number; middle: number; arms: string };

export type WheelData = RoomData & { wheels: WheelPart[] };

/** `arms`: its cells, north, east, south, west; `highs`: how high they start. */
export type Wheel = {
  cell: number;
  middle: number;
  arms: number[];
  highs: number[];
};

/** `gems`: their cells. The floors of `ground` are a `WELL` under the wheels. */
export type Hall = Room & { wheels: Wheel[]; gems: number[] };

/**
 * `turns`: how often each turntable was turned since the start, never cut down
 * to under four; `left`: the cells of the gems not taken yet.
 */
export type State = {
  at: number;
  turns: readonly number[];
  left: readonly number[];
};

const isWhole = (v: unknown, least: number, most: number): v is number =>
  Number.isInteger(v) && (v as number) >= least && (v as number) <= most;

function wheelProblem(wheel: unknown, w: number, h: number) {
  if (typeof wheel !== "object" || wheel === null) return "bad-wheel";
  const { x, y, middle, arms } = wheel as Record<string, unknown>;
  if (!isWhole(x, 1, w - 2) || !isWhole(y, 1, h - 2)) return "wheel-off-board";
  if (!isWhole(middle, 0, MAX_MIDDLE)) return "bad-middle";
  if (typeof arms !== "string" || !/^[0-3-]{4}$/.test(arms)) return "bad-arms";
  return arms === "----" ? "no-arms" : undefined;
}

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED, true);
  if (problem) return problem;
  const { ground, items, wheels } = data as WheelData;
  if (
    !Array.isArray(wheels) ||
    wheels.length < 1 ||
    wheels.length > MAX_WHEELS
  ) {
    return "wheel-count";
  }
  const [w, h] = [(ground[0] as string).length, ground.length];
  const under = new Set<number>();
  for (const wheel of wheels) {
    const bad = wheelProblem(wheel, w, h);
    if (bad) return bad;
    for (let y = wheel.y - 1; y <= wheel.y + 1; y++) {
      for (let x = wheel.x - 1; x <= wheel.x + 1; x++) {
        if (under.has(y * w + x)) return "wheels-overlap";
        under.add(y * w + x);
      }
    }
  }
  const things = [...items.join("")];
  for (const [i, c] of [...ground.join("")].entries()) {
    if ((c === ".") !== under.has(i)) return "bad-ground";
    if (c === "." && things[i] !== ".") return "item-on-wheel";
  }
  return undefined;
}

/** A room with its turntables and gems (a guide's need not be a level). */
export function hallOf(room: Room, wheels: readonly WheelPart[]): Hall {
  const { w, items } = room;
  return {
    ...room,
    gems: items.flatMap((c, i) => (c === "G" ? [i] : [])),
    wheels: wheels.map(({ x, y, middle, arms }) => {
      const cell = y * w + x;
      return {
        cell,
        middle,
        arms: [cell - w, cell + 1, cell + w, cell - 1],
        highs: [...arms].map((c) => (c === "-" ? WELL : Number(c))),
      };
    }),
  };
}

export function parseHall(data: unknown): Hall | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED, true);
  return room && hallOf(room, (data as WheelData).wheels);
}

/** The height of an arm's cell, `side` from north clockwise, after `turns`. */
export const armHeight = ({ highs }: Wheel, side: number, turns: number) =>
  highs[(((side - turns) % 4) + 4) % 4] ?? WELL;

/** The height of every cell, or a `WELL`, with the turntables as in `turns`. */
export function heightsOf(hall: Hall, turns: readonly number[]): number[] {
  const all = [...hall.ground];
  for (const [n, wheel] of hall.wheels.entries()) {
    all[wheel.cell] = wheel.middle;
    for (const [side, cell] of wheel.arms.entries())
      all[cell] = armHeight(wheel, side, turns[n] ?? 0);
  }
  return all;
}

/** The turntable that has its middle or an arm's place on `cell`, or -1. */
export const wheelAt = ({ wheels }: Hall, cell: number): number =>
  wheels.findIndex((w) => w.cell === cell || w.arms.includes(cell));

/** Turntable `n` a quarter on, with whoever stands on it. */
function turned({ wheels }: Hall, s: State, n: number): State {
  const { arms } = wheels[n] as Wheel;
  const side = arms.indexOf(s.at);
  return {
    ...s,
    at: side < 0 ? s.at : (arms[(side + 1) % 4] as number),
    turns: s.turns.map((t, i) => (i === n ? t + 1 : t)),
  };
}

/** The game; `hasTurns: false` leaves the turns out, for `idle`. */
export function gameOf(hall: Hall, hasTurns = true): RoomGame<State> {
  const { start, gems, wheels } = hall;
  // The heights are asked for at every move, and there are few of them.
  const known = new Map<string, number[]>();
  const heights = (turns: readonly number[]) => {
    const key = turns.map((t) => t % 4).join();
    const all = known.get(key) ?? heightsOf(hall, turns);
    known.set(key, all);
    return all;
  };
  return {
    start: { at: start, turns: wheels.map(() => 0), left: gems },
    key: (s) => `${s.at} ${s.turns.map((t) => t % 4).join()} ${s.left.join()}`,
    moves: (s) => {
      const high = heights(s.turns);
      const from = high[s.at] ?? 0;
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const at = beside(hall, s.at, letter);
        if (at < 0 || !canWalk(from, high[at] ?? WELL)) continue;
        const left = s.left.filter((gem) => gem !== at);
        const isGoal = left.length < s.left.length;
        all.push({
          letter,
          state: { ...s, at, left: isGoal ? left : s.left },
          isUse: false,
          isGoal,
        });
      }
      if (hasTurns) {
        for (const n of wheels.keys())
          all.push({
            letter: String(n + 1),
            state: turned(hall, s, n),
            isUse: true,
          });
      }
      return all;
    },
    isWon: (s) => s.at === hall.flag && s.left.length === 0,
  };
}

/** Where a play stands with its one time of turning: before, in it, or after. */
type Once = { state: State; phase: 0 | 1 | 2; wheel: string };

/**
 * The game with all its turns at one point of the way, one to three of one
 * turntable in a row, for `direct`.
 */
export function onceOf(hall: Hall): RoomGame<Once> {
  const game = gameOf(hall);
  return {
    start: { state: game.start, phase: 0, wheel: "" },
    key: (s) => `${s.phase} ${s.wheel} ${game.key(s.state)}`,
    moves: (s) =>
      game.moves(s.state).flatMap((m): Move<Once>[] => {
        const { letter, state } = m;
        if (!m.isUse) {
          const phase = s.phase === 0 ? 0 : 2;
          return [{ ...m, state: { state, phase, wheel: "" } }];
        }
        if (s.phase === 2 || (s.phase === 1 && s.wheel !== letter)) return [];
        return [{ ...m, state: { state, phase: 1, wheel: letter } }];
      }),
    isWon: (s) => game.isWon(s.state),
  };
}
