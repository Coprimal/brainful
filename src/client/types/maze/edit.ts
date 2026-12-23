import {
  beside,
  type Dir,
  DOORS,
  doorOf,
  KEYS,
  keyOf,
  levelProblem,
  MAX_COLS,
  MAX_ROWS,
  parseMaze,
  shortestWalk,
} from "../../../core/types/maze-sim.ts";
import type { Cell } from "../../board/pointer";
import type { EditorResult, Problem } from "../../create/editor.ts";
import { isRecord } from "../../store/guest.ts";

// The pure part of the maze editor. The author paints the map; a shortest walk
// is the solution. Each edit gives a new document, or the very same one when
// nothing changes, so that it makes no undo step.

/**
 * `rows`: as in the level, but not always playable: the start, the exit or a
 * key may be missing. None of them is ever there twice.
 */
export type Doc = { v: 1; rows: string[] };

export type Tool = "wall" | "path" | "start" | "exit" | "key" | "door";

type KeyLetter = "a" | "b" | "c" | "d";
/** What `place` puts on the map, as its letter there. */
export type Thing = "S" | "E" | KeyLetter | Uppercase<KeyLetter>;

/** The least width and height; the most are MAX_COLS and MAX_ROWS. */
export const MIN_SIDE = 3;
const START_SIDE = 9;

const WALL = "#";
const PATH = ".";
/** The letters that a map has at most once. */
const SINGLE = `SE${KEYS}`;
const LETTERS = WALL + PATH + SINGLE + DOORS;

const widthOf = ({ rows }: Doc) => rows[0]?.length ?? 0;

export const blank = (): Doc =>
  clear({
    v: 1,
    rows: new Array<string>(START_SIDE).fill(PATH.repeat(START_SIDE)),
  });

export function read(raw: unknown): Doc | null {
  if (!isRecord(raw) || raw.v !== 1 || !Array.isArray(raw.rows)) return null;
  const rows: unknown[] = [...raw.rows];
  if (rows.length < MIN_SIDE || rows.length > MAX_ROWS) return null;
  if (!rows.every((row) => typeof row === "string")) return null;
  const w = rows[0]?.length ?? 0;
  if (w < MIN_SIDE || w > MAX_COLS) return null;
  if (rows.some((row) => row.length !== w)) return null;
  const letters = [...rows.join("")];
  if (!letters.every((c) => LETTERS.includes(c))) return null;
  const single = letters.filter((c) => SINGLE.includes(c));
  return new Set(single).size === single.length ? { v: 1, rows } : null;
}

const NO_START: Problem = {
  text: {
    en: "There is no start. Place it on the map.",
    vi: "Chưa có điểm xuất phát. Hãy đặt nó lên bản đồ.",
  },
};
const NO_EXIT: Problem = {
  text: {
    en: "There is no exit. Place it on the map.",
    vi: "Chưa có lối ra. Hãy đặt nó lên bản đồ.",
  },
};
const NO_KEY: Problem["text"] = {
  en: "A door has no matching key on the map. Add the key or take the door away.",
  vi: "Có cửa chưa có chìa cùng màu trên bản đồ. Hãy thêm chìa hoặc bỏ cửa đi.",
};
const NO_WAY: Problem["text"] = {
  en: "The exit cannot be reached. Open a path, or move the key or door in the way.",
  vi: "Không đi tới được lối ra. Hãy mở đường, hoặc dời chìa hay cửa đang chặn.",
};
const NOT_PLAYABLE: Problem = {
  text: {
    en: "This map cannot be played. Undo the last change.",
    vi: "Bản đồ này không chơi được. Hãy hoàn tác thay đổi vừa rồi.",
  },
};
const NO_DOOR: Problem["text"] = {
  en: "A key opens no door. Keep it to mislead the player, or add its door.",
  vi: "Có chìa không mở cửa nào. Cứ để đó đánh lừa người chơi, hoặc thêm cửa cho nó.",
};

const cellsOf = ({ rows }: Doc, fits: (letter: string) => boolean): Cell[] =>
  rows.flatMap((row, y) =>
    [...row].flatMap((c, x) => (fits(c) ? [{ x, y }] : [])),
  );

function problemOf(doc: Doc): Problem {
  const text = doc.rows.join("");
  switch (levelProblem({ rows: doc.rows })) {
    case "starts":
      return NO_START;
    case "exits":
      return NO_EXIT;
    case "door-without-key":
      return {
        text: NO_KEY,
        cells: cellsOf(
          doc,
          (c) => doorOf(c) >= 0 && !text.includes(c.toLowerCase()),
        ),
      };
    case "unreachable":
      return { text: NO_WAY, cells: cellsOf(doc, (c) => c === "E") };
    default:
      return NOT_PLAYABLE;
  }
}

export function toData(doc: Doc): EditorResult {
  const { rows } = doc;
  const maze = parseMaze({ rows });
  const moves = maze && shortestWalk(maze);
  if (moves === null) return { problems: [problemOf(doc)] };
  const text = rows.join("");
  const cells = cellsOf(
    doc,
    (c) => keyOf(c) >= 0 && !text.includes(c.toUpperCase()),
  );
  return {
    data: { rows },
    solution: { moves },
    notes: cells.length > 0 ? [{ text: NO_DOOR, cells }] : [],
  };
}

/**
 * The cells of a shortest walk from the start to the exit, both too, or null.
 * A cell may come more than once: a key can be a detour.
 */
export function wayOut({ rows }: Doc): Cell[] | null {
  const maze = parseMaze({ rows });
  const moves = maze && shortestWalk(maze);
  if (!maze || moves === null) return null;
  const walk = [maze.start];
  let at = maze.start;
  for (const dir of moves) {
    at = beside(maze.w, maze.h, at, dir as Dir);
    walk.push(at);
  }
  return walk.map((i) => ({ x: i % maze.w, y: Math.floor(i / maze.w) }));
}

/** A w × h map from `at`; `doc` itself when that is the same map. */
function draw(
  doc: Doc,
  w: number,
  h: number,
  at: (x: number, y: number) => string,
): Doc {
  const rows = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => at(x, y)).join(""),
  );
  return rows.join() === doc.rows.join() ? doc : { v: 1, rows };
}

/** The same size; `change` gives the new letter of each cell. */
const redraw = (
  doc: Doc,
  change: (letter: string, x: number, y: number) => string,
): Doc =>
  draw(doc, widthOf(doc), doc.rows.length, (x, y) =>
    change(doc.rows[y]?.[x] ?? WALL, x, y),
  );

const isEnd = (letter: string) => letter === "S" || letter === "E";

/** Wall or path, also over a key or a door. The start and the exit stay. */
export const paint = (doc: Doc, cell: Cell, wall: boolean): Doc =>
  redraw(doc, (c, x, y) => {
    if (x !== cell.x || y !== cell.y || isEnd(c)) return c;
    return wall ? WALL : PATH;
  });

/**
 * Puts `what` on `cell`; the start, the exit or a key leaves its old cell. A
 * key or door that is already there goes away. Null when it is refused: the
 * start or the exit is in the way, or the cell is not on the map.
 */
export function place(doc: Doc, cell: Cell, what: Thing): Doc | null {
  const there = doc.rows[cell.y]?.[cell.x];
  if (there === undefined) return null;
  if (isEnd(there)) return there === what ? doc : null;
  const placed = there === what ? PATH : what;
  return redraw(doc, (c, x, y) => {
    if (x === cell.x && y === cell.y) return placed;
    return c === what && SINGLE.includes(c) ? PATH : c;
  });
}

/** `to` within the limits; the old side when it is no whole number. */
const sideOf = (to: number, old: number, most: number) =>
  Number.isInteger(to) ? Math.min(most, Math.max(MIN_SIDE, to)) : old;

/**
 * The old places that place `i` of a line comes from when its length goes from
 * `old` to `to`: one, or for a new place the two that it is put between.
 */
function sources(i: number, old: number, to: number): number[] {
  if (i === to - 1) return [old - 1];
  return i < old - 1 ? [i] : [old - 2, old - 1];
}

/**
 * Columns and rows come and go just before the last one, so the wall around
 * the map stays. A new cell is a wall only between two walls.
 */
export function resize(doc: Doc, toW: number, toH: number): Doc {
  const oldW = widthOf(doc);
  const oldH = doc.rows.length;
  const w = sideOf(toW, oldW, MAX_COLS);
  const h = sideOf(toH, oldH, MAX_ROWS);
  return draw(doc, w, h, (x, y) => {
    const from = sources(y, oldH, h).flatMap((row) =>
      sources(x, oldW, w).map((col) => doc.rows[row]?.[col] ?? WALL),
    );
    if (from.length === 1) return from[0] ?? WALL;
    return from.every((c) => c === WALL) ? WALL : PATH;
  });
}

/**
 * Only the size, the start and the exit stay, with a wall around. A missing
 * one goes to the first or last free cell inside; a 3 × 3 map has room for one
 * only.
 */
export function clear(doc: Doc): Doc {
  const w = widthOf(doc);
  const h = doc.rows.length;
  const isInside = (x: number, y: number) =>
    x > 0 && y > 0 && x < w - 1 && y < h - 1;
  const text = doc.rows.join("");
  const free = [...text].flatMap((c, i) =>
    isInside(i % w, Math.floor(i / w)) && !isEnd(c) ? [i] : [],
  );
  const start = text.includes("S") ? text.indexOf("S") : free.shift();
  const exit = text.includes("E") ? text.indexOf("E") : free.pop();
  return redraw(doc, (_, x, y) => {
    const i = y * w + x;
    if (i === start) return "S";
    if (i === exit) return "E";
    return isInside(x, y) ? PATH : WALL;
  });
}
