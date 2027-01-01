// Makes boards of Maze: a random growing tree, a few more openings, and doors on
// the way to the exit or to another key, with each key in a dead end. Of these
// the boards stay whose keys are all needed.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { direct, rate } from "../../src/core/types/maze.ts";
import {
  beside,
  DIRS,
  type Dir,
  doorOf,
  KEYS,
  keyOf,
  type Maze,
  type MazeData,
  parseMaze,
  shortestWalk,
  startOf,
  stateKey,
  step,
} from "../../src/core/types/maze-sim.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

type Shape = {
  prompt: string;
  /** Columns and rows, the wall around included: odd numbers. */
  sizes: readonly (readonly [w: number, h: number])[];
  keys: Range;
  /** Walls taken away from the tree. */
  loops: Range;
  /** The fewest steps of the shortest walk. */
  steps: number;
  effort: Range;
};

const KEYED = "Pick up the keys you need and walk to the exit.";

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    prompt: "Walk from the start to the exit.",
    sizes: [
      [7, 7],
      [9, 7],
      [7, 9],
      [9, 9],
    ],
    keys: [0, 0],
    loops: [0, 1],
    steps: 8,
    effort: [14, 60],
  },
  medium: {
    prompt: KEYED,
    sizes: [
      [9, 9],
      [11, 9],
      [9, 11],
      [11, 11],
    ],
    keys: [1, 2],
    loops: [0, 2],
    steps: 24,
    effort: [100, 290],
  },
  hard: {
    prompt: KEYED,
    sizes: [
      [13, 11],
      [15, 9],
      [15, 11],
    ],
    keys: [3, 4],
    loops: [0, 3],
    steps: 60,
    effort: [340, 999],
  },
};

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** A tree of corridors: its rows, with walls between and around them. */
function tree(next: () => number, [w, h]: Shape["sizes"][number]): string[][] {
  const map = Array.from({ length: h }, () => Array<string>(w).fill("#"));
  const first = {
    x: 2 * between(next, [0, (w - 3) / 2]) + 1,
    y: 2 * between(next, [0, (h - 3) / 2]) + 1,
  };
  map[first.y][first.x] = ".";
  const open = [first];
  // Going on from the newest cell makes long corridors, from any one short ones.
  const winding = next();
  while (open.length > 0) {
    const i =
      next() < winding ? open.length - 1 : Math.floor(next() * open.length);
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

/** The cells of a walk, the start first. */
function cellsOf({ w, h, start }: Maze, moves: string): number[] {
  const cells = [start];
  for (const dir of moves as Iterable<Dir>)
    cells.push(beside(w, h, cells[cells.length - 1], dir));
  return cells;
}

/** A map of the shape; whether its keys are needed has to be asked. */
function drawn(next: () => number, shape: Shape): MazeData | null {
  const size = pick(next, shape.sizes);
  const [w, h] = size;
  const cells = tree(next, size).flat();
  const isPassage = (i: number) => (i % w) % 2 !== Math.floor(i / w) % 2;
  const open = (i: number) => cells[i] !== "#";
  const nearOf = (i: number) => DIRS.map((dir) => beside(w, h, i, dir));
  const inside = [...cells.keys()].filter((i) => !nearOf(i).includes(-1));
  const walls = inside.filter((i) => isPassage(i) && !open(i));
  for (let n = between(next, shape.loops); n > 0; n--)
    cells[pick(next, walls)] = ".";

  const shuffled = shuffler(next);
  const ends = shuffled(
    inside.filter((i) => open(i) && nearOf(i).filter(open).length === 1),
  );
  const count = between(next, shape.keys);
  const [start, exit, ...rooms] = ends;
  if (rooms.length < count) return null;
  cells[start] = "S";
  cells[exit] = "E";
  const rows = () =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  const plain = parseMaze({ rows: rows() });
  if (!plain) return null;
  const goals = [exit];
  for (const letter of shuffled([...KEYS]).slice(0, count)) {
    const goal = pick(next, goals);
    const way = cellsOf(plain, shortestWalk({ ...plain, exit: goal }) ?? "");
    const free = way.filter((i) => isPassage(i) && cells[i] === ".");
    const room = rooms.pop();
    if (free.length === 0 || room === undefined) return null;
    cells[pick(next, free)] = letter.toUpperCase();
    cells[room] = letter;
    goals.push(room);
  }
  return { rows: rows() };
}

/** Whether there is no way to the exit without some key, for each of them. */
const isEachKeyNeeded = (maze: Maze): boolean =>
  maze.key
    .filter((k) => k >= 0)
    .every(
      (k) =>
        shortestWalk({
          ...maze,
          walls: maze.walls.map((wall, i) => wall || maze.door[i] === k),
        }) === null,
    );

/** The places, each with the keys held there, that a search looks at before
 * the exit when it takes the nearest ones first. */
function looksOf(maze: Maze): number {
  const states = [startOf(maze)];
  const seen = new Set(states.map((state) => stateKey(maze, state)));
  for (const [i, state] of states.entries()) {
    if (state.at === maze.exit) return i;
    for (const dir of DIRS) {
      const r = step(maze, state, dir);
      if (!("state" in r) || seen.has(stateKey(maze, r.state))) continue;
      seen.add(stateKey(maze, r.state));
      states.push(r.state);
    }
  }
  return states.length;
}

function partsOf(data: unknown) {
  const maze = parseMaze(data) as Maze;
  return {
    maze,
    steps: (shortestWalk(maze) as string).length,
    keys: maze.key.filter((k) => k >= 0).length,
    looks: looksOf(maze),
  };
}

const effortOf = (data: unknown): number => {
  const { steps, keys, looks } = partsOf(data);
  return steps + 60 * keys + Math.round(looks / 2);
};

/** Without the border lines beyond one that hold nothing but walls. */
function cut(rows: readonly string[]): string[] {
  const isWall = (row?: string) => row !== undefined && /^#*$/.test(row);
  let kept = [...rows];
  for (let side = 0; side < 4; side++) {
    while (isWall(kept[0]) && isWall(kept[1])) kept = kept.slice(1);
    kept = turnRows(kept, 3); // a quarter turn: each side is the top once
  }
  return kept;
}

/** The keys named in the order in which they or their doors are read. */
function named(rows: readonly string[]): string[] {
  const names: number[] = [];
  return rows.map((row) =>
    row.replace(/[a-d]/gi, (c) => {
      const k = Math.max(keyOf(c), doorOf(c));
      if (!names.includes(k)) names.push(k);
      const name = KEYS[names.indexOf(k)];
      return keyOf(c) >= 0 ? name : name.toUpperCase();
    }),
  );
}

/** The least text over the turns of the map and the names of the keys. */
function same(data: unknown): string {
  const rows = cut((data as MazeData).rows);
  return TURNS.map((turn) => canonical(named(turnRows(rows, turn)))).sort(
    (a, b) => (a < b ? -1 : 1),
  )[0];
}

export const maker = (): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    const data = drawn(next, shape);
    if (!data) return { no: "no room for the keys" };
    if (parseMaze(data) === null) return { no: "no way" };
    const { maze, steps, keys, looks } = partsOf(data);
    if (!isEachKeyNeeded(maze)) return { no: "a key is not needed" };
    if (steps < shape.steps) return { no: "too short" };
    const effort = effortOf(data);
    const [least, most] = shape.effort;
    if (effort < least || effort > most)
      return { no: "the effort of another band" };
    if (direct(data) !== (aim === "easy")) return { no: "a deep wrong way" };
    const rating = rate(data);
    if (rating === "unrated" || rating.difficulty !== aim)
      return { no: "rated as another band" };
    return {
      data,
      effort,
      prompt: shape.prompt,
      facts: {
        columns: maze.w,
        rows: maze.h,
        steps,
        keys,
        "cells looked at": looks,
        rate: rating.score,
      },
    };
  },
  same,
  effortOf,
});
