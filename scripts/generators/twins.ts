// Makes rooms of Twins: random ground with its walkers, and the flags where
// they stand at some moment, all on the floor. Flags change nothing about the
// walking, so one look at all positions finds the best places for them: none
// that the walkers come to without a climb or, on hard, without a tower of
// three. Small changes then make the room harder.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type Move,
  playSeen,
  type RoomData,
  type RoomGame,
  replayRoom,
  SOLVE_BUDGET,
  search,
} from "../../src/core/room.ts";
import { direct, idle, seen } from "../../src/core/types/twins.ts";
import {
  gameOf as gameOfStage,
  parseStage,
  type Stage,
  type State,
  stageOf,
} from "../../src/core/types/twins-sim.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import {
  bestTurn,
  between,
  improve,
  isLost,
  lostIn,
  type Measured,
  type Range,
  turned,
} from "./room-kit.ts";

/** What the rooms of an aim are like: the size table, and how they are drawn. */
type Shape = {
  side: number;
  walkers: number;
  moves: Range;
  /** Climbs onto a head. */
  climbs: Range;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort drawn from these, and not above. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: 4,
    walkers: 2,
    moves: [4, 8],
    climbs: [1, 1],
    plateaus: [3, 6],
    target: [9, 13],
  },
  medium: {
    side: 5,
    walkers: 2,
    moves: [10, 14],
    climbs: [1, 1],
    plateaus: [3, 7],
    target: [15, 21],
  },
  hard: {
    side: 5,
    walkers: 3,
    moves: [18, 26],
    climbs: [2, 6],
    plateaus: [3, 7],
    target: [38, 50],
  },
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 2, 2, 3, 3, 3];

/** A room with more positions is not looked at. */
const POSITIONS = 4_000;
/** Rooms drawn for a start before the try is given up. */
const STARTS = 10_000;
/** Changes tried before a room that got no harder is left as it is. */
const ROUND = 150;

type Way = { moves: number; climbs: number };

/** The game with numbers for its keys: looking them up is most of the work. */
const gameOf = (stage: Stage): RoomGame<State> => ({
  ...gameOfStage(stage),
  key: ({ walkers }) =>
    walkers
      .map(({ cell, z }) => cell * 8 + z)
      .sort((a, b) => a - b)
      .reduce((n, place) => n * 288 + place, 0),
});

/**
 * The fewest moves that win, and of each count the least that a way of so many
 * moves has: so both are the same however the room lies. Null when no way is
 * known. `countsOf` says what one move adds to each of the `counts` numbers.
 */
function fewest<State>(
  game: RoomGame<State>,
  counts: number,
  countsOf: (from: State, move: Move<State>) => number[],
): { moves: number; least: number[] } | null {
  type Node = { state: State; least: number[] };
  const lower = (a: number[], b: number[]) =>
    a.map((n, i) => Math.min(n, b[i] ?? n));
  const start = { state: game.start, least: new Array<number>(counts).fill(0) };
  const had = new Set([game.key(game.start)]);
  let ring: Node[] = [start];
  for (let moves = 1; ring.length > 0; moves++) {
    const next = new Map<string | number, Node>();
    let won: number[] | null = null;
    for (const from of ring) {
      for (const move of game.moves(from.state)) {
        const key = game.key(move.state);
        if (had.has(key)) continue;
        const more = countsOf(from.state, move);
        const least = more.map((n, i) => n + (from.least[i] ?? 0));
        const old = next.get(key);
        if (game.isWon(move.state)) won = lower(won ?? least, least);
        else if (old) old.least = lower(old.least, least);
        else next.set(key, { state: move.state, least });
      }
    }
    if (won) return { moves, least: won };
    for (const key of next.keys()) had.add(key);
    if (had.size > SOLVE_BUDGET) return null;
    ring = [...next.values()];
  }
  return null;
}

/** The fewest moves that win, and the fewest climbs in so many moves. */
function wayOf(stage: Stage): Way | null {
  const way = fewest(gameOf(stage), 1, (_, { isUse }) => [isUse ? 1 : 0]);
  return way && { moves: way.moves, climbs: way.least[0] ?? 0 };
}

const effortFrom = ({ moves, climbs }: Way, walkers: number): number =>
  moves + 5 * climbs + 10 * (walkers - 2);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const stage = parseStage(data);
  const way = stage && wayOf(stage);
  if (!way) throw new Error("effortOf: a room without a known way");
  return effortFrom(way, stage.starts.length);
}

const lying = (data: RoomData, turn: Turn): RoomData =>
  turned(data, ["ground", "items"], turn);

const dataOf = ({ w, h, ground, items }: Stage): RoomData => {
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  return { ground: rows(ground), items: rows(items) };
};

/**
 * The positions of a stage, each with the fewest moves that lead to it and the
 * fewest climbs in so many moves.
 */
type Positions = Map<string | number, { state: State } & Way>;

/** All positions by the moves that are `allowed`; null above POSITIONS. */
function positionsOf(
  stage: Stage,
  allowed: (move: Move<State>) => boolean = () => true,
): Positions | null {
  const game = gameOf(stage);
  const found: Positions = new Map();
  found.set(game.key(game.start), { state: game.start, moves: 0, climbs: 0 });
  for (const { state, moves, climbs } of found.values()) {
    for (const move of game.moves(state)) {
      if (!allowed(move)) continue;
      const key = game.key(move.state);
      const way = { moves: moves + 1, climbs: climbs + (move.isUse ? 1 : 0) };
      const old = found.get(key);
      if (old) {
        if (old.moves === way.moves && old.climbs > way.climbs) {
          old.climbs = way.climbs;
        }
        continue;
      }
      if (found.size >= POSITIONS) return null;
      found.set(key, { state: move.state, ...way });
    }
  }
  return found;
}

/** Whether all three stand on top of each other. */
const isTower = ({ state: { walkers } }: Move<State>): boolean =>
  walkers.every((one) => one.cell === walkers[0]?.cell);

/**
 * The stage with its flags where that is the most work, within the shape and
 * not above `most`, or null when there is no such place.
 */
function flagged(
  stage: Stage,
  { moves, climbs }: Shape,
  most: number,
): Measured<Stage> | null {
  const all = positionsOf(stage);
  // Without a climb onto a head or, of three, without a tower of all.
  const plain =
    all &&
    positionsOf(stage, (move) =>
      stage.starts.length > 2 ? !isTower(move) : !move.isUse,
    );
  if (!plain) return null;
  let best: { flags: number[]; effort: number } | null = null;
  for (const [key, { state, ...way }] of all) {
    if (way.moves > moves[1] || way.climbs > climbs[1]) continue;
    const effort = effortFrom(way, state.walkers.length);
    if (effort > most || (best && effort <= best.effort)) continue;
    if (plain.has(key)) continue;
    const isOnFloor = state.walkers.every(
      ({ cell, z }) => z === stage.ground[cell] && !stage.starts.includes(cell),
    );
    if (!isOnFloor) continue;
    best = { flags: state.walkers.map(({ cell }) => cell), effort };
  }
  if (!best) return null;
  const { flags, effort } = best;
  const items = stage.ground.map((_, i) =>
    stage.starts.includes(i) ? "S" : flags.includes(i) ? "F" : ".",
  );
  return { room: stageOf({ ...stage, items }), effort };
}

/** Random ground with its walkers, no flags yet. */
function draw(next: () => number, { side, walkers, plateaus }: Shape): Stage {
  const ground = new Array<number>(side * side).fill(0);
  for (let n = between(next, plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const [x, y] = [between(next, [0, side - w]), between(next, [0, side - h])];
    const z = HEIGHTS[between(next, [0, HEIGHTS.length - 1])] ?? 0;
    for (let i = 0; i < w * h; i++) {
      ground[(y + Math.floor(i / w)) * side + x + (i % w)] = z;
    }
  }
  const starts = shuffler(next)([...ground.keys()]).slice(0, walkers);
  const items = ground.map((_, i) => (starts.includes(i) ? "S" : "."));
  return stageOf({ w: side, h: side, ground, items, start: -1, flag: -1 });
}

/** The stage with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, stage: Stage): Stage | null {
  const { ground, items, starts } = stage;
  const i = between(next, [0, ground.length - 1]);
  if (next() < 0.4) {
    // A walker starts on another cell.
    const from = starts[between(next, [0, starts.length - 1])];
    if (items[i] === "S") return null;
    const moved = items.map((c, k) => (k === i ? "S" : k === from ? "." : c));
    return stageOf({ ...stage, items: moved });
  }
  const z = between(next, [0, 3]);
  if (z === ground[i]) return null;
  return { ...stage, ground: ground.map((old, k) => (k === i ? z : old)) };
}

type Solved = { data: RoomData; stage: Stage; way: Way };

function solved(data: RoomData): Solved | null {
  const stage = parseStage(data);
  const way = stage && wayOf(stage);
  return way && { data, stage, way };
}

/** Whether a walker or a flag is hidden in the first view. */
const isHidden = (stage: Stage): boolean =>
  isLost(stage, {
    ground: stage.ground,
    boxes: [],
    pieces: [...stage.starts, ...stage.flags],
  });

/** Whether some cell of the fewest moves is hidden from all four sides. */
function isLostLater(stage: Stage): boolean {
  const game = gameOf(stage);
  const r = search(game, game.start, SOLVE_BUDGET);
  if (r.kind !== "found") return true;
  const { states } = replayRoom(game, r.moves);
  const pieces = states.flatMap(({ walkers }) => walkers.map((o) => o.cell));
  const sight = {
    ground: stage.ground,
    boxes: [],
    pieces: [...new Set(pieces)],
  };
  return playSeen(stage, [sight]) === "never";
}

const bestLying = (stage: Stage) =>
  bestTurn(dataOf(stage), {
    turned: lying,
    isLost: (data) => isHidden(parseStage(data) ?? stage),
    solve: solved,
    seen,
  });

/** The room made harder up to `target`, or as far as it goes. */
function harder(
  next: () => number,
  from: Measured<Stage>,
  target: number,
  shape: Shape,
): Stage {
  // Of two rooms of the same effort the later one counts more, so the climb
  // goes on sideways where nothing leads up.
  let n = 0;
  const measure = (stage: Stage) => {
    const found = flagged(stage, shape, target);
    return found && { ...found, effort: found.effort + n++ / 1e6 };
  };
  const isFair = (stage: Stage) => !isHidden(stage) && !isLostLater(stage);
  let { room, effort } = from;
  while (effort < target) {
    const climb = { steps: ROUND, target, change: changed, measure, isFair };
    room = improve(next, { room, effort }, climb);
    const now = flagged(room, shape, target)?.effort ?? effort;
    if (now <= effort) break;
    effort = now;
  }
  return room;
}

/** The cells where no walker can ever be. */
function deadCells(stage: Stage): Set<number> {
  const game = gameOf(stage);
  const dead = new Set(stage.ground.keys());
  const had = new Set([game.key(game.start)]);
  const states = [game.start];
  for (const state of states) {
    for (const cell of state.walkers.map((o) => o.cell)) dead.delete(cell);
    if (game.isWon(state)) continue;
    for (const { state: to } of game.moves(state)) {
      const key = game.key(to);
      if (had.has(key)) continue;
      had.add(key);
      states.push(to);
    }
  }
  return dead;
}

/**
 * Whether more than a third of the room is dead, or a whole line at its
 * border: then it is a smaller room with something beside it.
 */
function hasDeadArea({ w, h }: Stage, dead: Set<number>): boolean {
  const row = [...Array(w).keys()];
  const column = [...Array(h).keys()].map((y) => y * w);
  const lines = [
    row,
    row.map((i) => i + (h - 1) * w),
    column,
    column.map((i) => i + w - 1),
  ];
  return (
    dead.size > (w * h) / 3 ||
    lines.some((line) => line.every((i) => dead.has(i)))
  );
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  { data, way, isHome }: Solved & { isHome: boolean },
): string | undefined {
  const { moves, climbs } = SHAPES[aim];
  if (way.moves < moves[0] || way.climbs < climbs[0]) return "too short";
  if (way.moves > moves[1] || way.climbs > climbs[1]) return "too long";
  if (aim !== "easy") return direct(data) ? "too short" : undefined;
  if (!isHome) return "hidden";
  return direct(data) ? undefined : "not direct";
}

const twins: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    let from: Measured<Stage> | null = null;
    const target = between(next, shape.target);
    for (let n = 0; n < STARTS && !from; n++) {
      from = flagged(draw(next, shape), shape, target);
    }
    if (!from) return { no: "no start" };
    const room = harder(next, from, target, shape);
    if (idle(dataOf(room))) return { no: "idle" };
    const counts = lostIn(gameOf(room));
    if (!counts) return { no: "too large" };
    if (aim === "easy" && counts.lost > 0) return { no: "dead end" };
    if (hasDeadArea(room, deadCells(room))) return { no: "dead area" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const no = refusal(aim, best);
    if (no) return { no };
    const { data, stage, way } = best;
    return {
      data,
      effort: effortFrom(way, stage.starts.length),
      facts: {
        size: stage.w,
        walkers: stage.starts.length,
        moves: way.moves,
        "climbs onto a head": way.climbs,
        positions: counts.positions,
        "lost positions": counts.lost,
      },
    };
  },
  same(data) {
    const texts = TURNS.map((turn) => canonical(lying(data as RoomData, turn)));
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  effortOf,
};

export const maker = (): Generator => ({ ...twins });
