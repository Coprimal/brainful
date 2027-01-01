// Makes boards of Timed Gates: a random maze whose shortest walk is known, then
// gates on that walk which do not let it through and hourglasses off it, one
// after another. Each of them stays only when all so far change the walk.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { direct, type GatesData, idle } from "../../src/core/types/gates.ts";
import {
  beside,
  type ClockEntry,
  DIRS,
  type Dir,
  MAX_CLOCK,
  type Maze,
  parseMaze,
  shortestWalk,
  startOf,
  step,
} from "../../src/core/types/maze-sim.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

type Kind = "until" | "from" | "set";

type Shape = {
  prompt: string;
  /** Columns and rows: odd numbers, without a wall around. */
  sizes: readonly (readonly [w: number, h: number])[];
  /** Walls taken away from the tree. */
  loops: Range;
  key: boolean;
  /** What is added together, in this order. */
  parts: readonly (readonly Kind[])[];
  /** The numbers of the hourglasses. */
  sets: Range;
  /** The number of the gates that shut, where the prompt says it. */
  until?: number;
  /** How many gates the shortest walk may leave aside. */
  avoided: number;
  steps: Range;
  /** The least. */
  effort: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    prompt:
      "Walk from the start to the exit. The clock counts your steps, and the gate is open only while the clock shows 0 to 4. An hourglass sets the clock back to 0, so the gate opens again.",
    sizes: [
      [5, 5],
      [7, 5],
      [5, 7],
    ],
    loops: [0, 1],
    key: false,
    parts: [["set", "until"]],
    sets: [0, 0],
    until: 5,
    avoided: 0,
    steps: [6, 12],
    effort: 0,
  },
  medium: {
    prompt:
      "Walk to the exit. The clock counts your steps: some gates shut after a number of steps, another one opens only after a number of steps. An hourglass sets the clock to the number on it.",
    sizes: [
      [7, 7],
      [9, 7],
      [7, 9],
    ],
    loops: [1, 4],
    key: false,
    parts: [["set", "until"], ["set", "from"], ["until"]],
    sets: [0, 8],
    avoided: 0,
    steps: [14, 28],
    effort: 130,
  },
  hard: {
    prompt:
      "Get the key and walk to the exit. The clock counts your steps: some gates shut after a number of steps, others open only after a number of steps. An hourglass sets the clock to the number on it, which does not always help.",
    sizes: [[9, 9]],
    loops: [4, 10],
    key: true,
    parts: [
      ["from"],
      ["set", "until"],
      ["until"],
      ["set", "from"],
      ["set", "until"],
    ],
    sets: [0, 12],
    avoided: 1,
    steps: [24, 40],
    effort: 250,
  },
};

/** How many steps a gate without an hourglass of its own is off at most. */
const LATE = 8;
/** How often a part of the clock is tried in other places. */
const TRIES = 150;

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** A tree of corridors as rows of cells, with walls between them. */
function tree(next: () => number, [w, h]: Shape["sizes"][number]): string[][] {
  const map = Array.from({ length: h }, () => Array<string>(w).fill("#"));
  const first = {
    x: 2 * between(next, [0, (w - 1) / 2]),
    y: 2 * between(next, [0, (h - 1) / 2]),
  };
  map[first.y][first.x] = ".";
  const open = [first];
  while (open.length > 0) {
    // From the newest cell, which makes long corridors, or from any.
    const i = next() < 0.7 ? open.length - 1 : Math.floor(next() * open.length);
    const { x, y } = open[i];
    const free = [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ].filter(([dx, dy]) => map[y + dy]?.[x + dx] === "#");
    if (free.length === 0) {
      open.splice(i, 1);
      continue;
    }
    const [dx, dy] = pick(next, free);
    map[y + dy / 2][x + dx / 2] = ".";
    map[y + dy][x + dx] = ".";
    open.push({ x: x + dx, y: y + dy });
  }
  return map;
}

/** A gate or an hourglass on a cell. */
type Part = { at: number; entry: ClockEntry };

/** The level data of a map and the parts on it, numbered as they are read. */
function dataOf(cells: readonly string[], w: number, parts: Part[]): GatesData {
  const clock: ClockEntry[] = [];
  const names = new Map<string, number>();
  const map = [...cells];
  for (const { at, entry } of [...parts].sort((a, b) => a.at - b.at)) {
    const name = canonical(entry);
    if (!names.has(name)) names.set(name, clock.push(entry));
    map[at] = String(names.get(name));
  }
  const rows = Array.from({ length: map.length / w }, (_, y) =>
    map.slice(y * w, (y + 1) * w).join(""),
  );
  return { rows, clock };
}

/** The maze with one more part of the clock. */
function added(maze: Maze, { at, entry }: Part): Maze {
  const number = (list: number[], n = -1) => {
    const copy = [...list];
    copy[at] = n;
    return copy;
  };
  const { until, from, set } = entry as Partial<Record<Kind, number>>;
  return {
    ...maze,
    until: number(maze.until, until),
    from: number(maze.from, from),
    set: number(maze.set, set),
    last: Math.max(maze.last, until ?? from ?? set ?? 0),
  };
}

/** Each step of a walk: the cell it enters, and its number on the clock. */
function stepsOf(maze: Maze, moves: string): { to: number; n: number }[] {
  let state = startOf(maze);
  const steps: { to: number; n: number }[] = [];
  for (const dir of moves as Iterable<Dir>) {
    const r = step(maze, state, dir);
    if (!("state" in r)) break;
    steps.push({ to: r.state.at, n: state.clock + 1 });
    state = r.state;
  }
  return steps;
}

/** What the walls alone say, which stay while the clock gets its parts. */
type Plan = {
  /** The open cells beside each cell. */
  near: readonly (readonly number[])[];
  /** The steps from a cell to each other one, with all gates and doors open. */
  farFrom: (at: number) => readonly number[];
};

function planOf({ w, h, walls }: Maze): Plan {
  const near = walls.map((_, i) =>
    DIRS.map((dir) => beside(w, h, i, dir)).filter(
      (to) => to >= 0 && !walls[to],
    ),
  );
  const known = new Map<number, number[]>();
  const farFrom = (at: number) => {
    const far = known.get(at) ?? walls.map(() => Number.POSITIVE_INFINITY);
    if (known.has(at)) return far;
    known.set(at, far);
    far[at] = 0;
    const cells = [at];
    // The loop also walks what it adds.
    for (const from of cells)
      for (const to of near[from])
        if (far[to] === Number.POSITIVE_INFINITY) {
          far[to] = far[from] + 1;
          cells.push(to);
        }
    return far;
  };
  return { near, farFrom };
}

/**
 * The walk that `shortestWalk` finds, or null when it has more than `most`
 * steps. Thousands are asked for before a board is done, so this one knows only
 * the key `a`, works on plain numbers and leaves out what is too far off.
 */
function walkWithin(maze: Maze, plan: Plan, most: number): string | null {
  const { w, h, key, door, until, from, set, last } = maze;
  const home = plan.farFrom(maze.exit);
  const clocks = last + 1;
  const cameFrom = new Int32Array(w * h * 2 * clocks).fill(-1);
  const first = maze.start * 2 * clocks;
  cameFrom[first] = first;
  let ring = [first];
  for (let n = 0; n < most && ring.length > 0; n++) {
    const further: number[] = [];
    for (const state of ring) {
      const at = Math.floor(state / (2 * clocks));
      const held = Math.floor(state / clocks) % 2;
      const now = (state % clocks) + 1;
      for (const to of plan.near[at]) {
        if (n + 1 + home[to] > most || (door[to] >= 0 && !held)) continue;
        if ((until[to] >= 0 && now > until[to]) || now < from[to]) continue;
        const clock = Math.min(set[to] >= 0 ? set[to] : now, last);
        const next = (to * 2 + (key[to] >= 0 ? 1 : held)) * clocks + clock;
        if (cameFrom[next] >= 0) continue;
        cameFrom[next] = state;
        if (to === maze.exit) return spelled(maze, cameFrom, next, clocks);
        further.push(next);
      }
    }
    ring = further;
  }
  return null;
}

/** The moves that lead to a state of `walkWithin`. */
function spelled(
  { w, h }: Maze,
  cameFrom: Int32Array,
  end: number,
  clocks: number,
): string {
  const cellOf = (state: number) => Math.floor(state / (2 * clocks));
  let moves = "";
  for (let to = end; cameFrom[to] !== to; to = cameFrom[to]) {
    const from = cellOf(cameFrom[to]);
    moves = DIRS.find((dir) => beside(w, h, from, dir) === cellOf(to)) + moves;
  }
  return moves;
}

/** The maze with all gates open. */
const opened = (maze: Maze): Maze => ({
  ...maze,
  until: maze.until.map(() => -1),
  from: maze.from.map(() => -1),
});

/**
 * Whether the walk is a fair one and goes through all gates but `avoided`, no
 * gate is as good as a wall, and each part of the clock changes the walk.
 */
function isFair(
  maze: Maze,
  plan: Plan,
  parts: readonly Part[],
  moves: string,
  avoided: number,
): boolean {
  const cells = [maze.start];
  for (const { to, n } of stepsOf(maze, moves)) {
    // A step to spare at a gate that shuts.
    if (n === maze.until[to]) return false;
    const last = cells[cells.length - 1];
    // To and fro only for what lies there.
    if (
      to === cells[cells.length - 2] &&
      maze.set[last] < 0 &&
      maze.key[last] < 0
    )
      return false;
    cells.push(to);
  }
  const around = parts.filter(
    ({ at, entry }) => !("set" in entry) && !cells.includes(at),
  );
  if (around.length > avoided) return false;
  const matters = parts.every(({ at }) => {
    const without = added(maze, { at, entry: {} as ClockEntry });
    return walkWithin(without, plan, moves.length)?.length !== moves.length;
  });
  return (
    matters &&
    around.every(({ at }) => shortestWalk({ ...maze, exit: at }) !== null)
  );
}

/**
 * A gate on the walk that refuses it, where wanted with an hourglass from which
 * one can come to the gate in time; null when these places do not do.
 */
function withPart(
  next: () => number,
  maze: Maze,
  plan: Plan,
  moves: string,
  kinds: readonly Kind[],
  shape: Shape,
): Part[] | null {
  const isFree = (i: number) =>
    !maze.walls[i] &&
    i !== maze.start &&
    i !== maze.exit &&
    [maze.key, maze.door, maze.until, maze.from, maze.set].every(
      (list) => list[i] < 0,
    );
  const way = stepsOf(maze, moves).filter(({ to }) => isFree(to));
  if (way.length === 0) return null;
  const { to, n: now } = pick(next, way);
  const shuts = kinds.includes("until");
  let range: Range = shuts
    ? [Math.max(1, now - LATE), now - 1]
    : [now + 1, now + LATE];
  const parts: Part[] = [];
  if (kinds.includes("set")) {
    const free = maze.walls.flatMap((_, i) =>
      isFree(i) && i !== to ? [i] : [],
    );
    if (free.length === 0) return null;
    const at = pick(next, free);
    const set = between(next, shape.sets);
    const then = set + plan.farFrom(at)[to];
    range = shuts ? [then + 1, now - 1] : [now + 1, then];
    parts.push({ at, entry: { set } });
  }
  const [least, most] = range;
  const number = shape.until ?? between(next, range);
  if (number < least || number > Math.min(most, MAX_CLOCK)) return null;
  const entry = shuts ? { until: number } : { from: number };
  return [...parts, { at: to, entry }];
}

/** A board of the shape, or why there is none. */
function drawn(
  next: () => number,
  shape: Shape,
): { data: GatesData } | { no: string } {
  const size = pick(next, shape.sizes);
  const [w, h] = size;
  const cells = tree(next, size).flat();
  const nearOf = (i: number) =>
    DIRS.map((dir) => beside(w, h, i, dir)).filter((to) => cells[to] === ".");
  const all = [...cells.keys()];
  for (let n = between(next, shape.loops); n > 0; n--) {
    const walls = all.filter((i) => cells[i] === "#" && nearOf(i).length === 2);
    if (walls.length > 0) cells[pick(next, walls)] = ".";
  }
  const ends = shuffler(next)(all.filter((i) => nearOf(i).length === 1));
  const [start, exit, room] = ends;
  if (exit === undefined || (shape.key && room === undefined))
    return { no: "too few dead ends" };
  cells[start] = "S";
  cells[exit] = "E";
  const mapOf = () => parseMaze({ rows: dataOf(cells, w, []).rows });
  if (shape.key) {
    const plain = mapOf();
    if (!plain) return { no: "no way" };
    // A door that every way to the exit goes through, and some way to the key
    // does not.
    const doors = all.filter((door) => {
      if (cells[door] !== "." || door === room) return false;
      const walls = plain.walls.map((wall, i) => wall || i === door);
      const far = planOf({ ...plain, walls }).farFrom(start);
      return far[exit] === Number.POSITIVE_INFINITY && far[room] < far[exit];
    });
    if (doors.length === 0) return { no: "no place for the door" };
    cells[pick(next, doors)] = "A";
    cells[room] = "a";
  }

  const bare = mapOf();
  const first = bare && shortestWalk(bare);
  if (!first) return { no: "no way" };
  const plan = planOf(bare);
  let maze = bare;
  let moves = first;
  let parts: Part[] = [];
  for (const [i, kinds] of shape.parts.entries()) {
    let isAdded = false;
    for (let n = 0; n < TRIES && !isAdded; n++) {
      const more = withPart(next, maze, plan, moves, kinds, shape);
      if (!more) continue;
      const tried = more.reduce(added, maze);
      const walk = walkWithin(tried, plan, shape.steps[1]);
      if (!walk) continue;
      if (!isFair(tried, plan, [...parts, ...more], walk, shape.avoided))
        continue;
      [maze, moves, parts, isAdded] = [tried, walk, [...parts, ...more], true];
    }
    if (!isAdded) return { no: `no place for part ${i + 1} of the clock` };
  }
  return { data: dataOf(cells, w, parts) };
}

function partsOf(data: unknown) {
  const maze = parseMaze(data) as Maze;
  const moves = shortestWalk(maze) as string;
  const walk = stepsOf(maze, moves);
  const straight = stepsOf(opened(maze), shortestWalk(opened(maze)) ?? "");
  const count = (list: readonly number[]) => list.filter((n) => n >= 0).length;
  return {
    steps: moves.length,
    gates: count(maze.until) + count(maze.from),
    "gates that refuse the direct way": straight.filter(
      ({ to, n }) =>
        (maze.until[to] >= 0 && n > maze.until[to]) || n < maze.from[to],
    ).length,
    hourglasses: count(maze.set),
    "hourglasses used": new Set(
      walk.filter(({ to }) => maze.set[to] >= 0).map(({ to }) => to),
    ).size,
    keys: count(maze.key),
  };
}

function effortOf(data: unknown): number {
  const parts = partsOf(data);
  return (
    parts.steps +
    30 * parts["gates that refuse the direct way"] +
    60 * parts["hourglasses used"] +
    60 * parts.keys
  );
}

/** Without the border lines that hold nothing but walls. */
function cut(map: readonly string[]): string[] {
  let kept = [...map];
  for (let side = 0; side < 4; side++) {
    while (/^#*$/.test(kept[0])) kept = kept.slice(1);
    kept = turnRows(kept, 3); // a quarter turn: each side is the top once
  }
  return kept;
}

/** The least text over the turns, with the clock's entries in their cells. */
function same(data: unknown): string {
  const { rows, clock } = data as GatesData;
  const texts = TURNS.map((turn) =>
    turnRows(cut(rows), turn)
      .join("/")
      .replace(/\d/g, (d) => canonical(clock[Number(d) - 1])),
  );
  return texts.sort((a, b) => (a < b ? -1 : 1))[0];
}

export const maker = (): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    const board = drawn(next, shape);
    if ("no" in board) return board;
    const { data } = board;
    const parts = partsOf(data);
    if (parts.steps < shape.steps[0]) return { no: "too short" };
    if (idle(data)) return { no: "solved without the hourglasses" };
    const effort = effortOf(data);
    if (effort < shape.effort) return { no: "the effort of another band" };
    if (aim === "easy" && !direct(data)) return { no: "a way to get stuck" };
    return {
      data,
      effort,
      prompt: shape.prompt,
      facts: {
        columns: data.rows[0].length,
        rows: data.rows.length,
        ...parts,
      },
    };
  },
  same,
  effortOf,
});
