import { type Rating, rateBy } from "../rating.ts";
import {
  beside,
  DIRS,
  type Dir,
  type MazeData,
  parseMaze,
  shortestWalk,
} from "./maze-sim.ts";

// How hard a maze level is (Maze), for the level editor: what the shortest
// walk to the exit asks of the walker. No budget: the search behind it is
// bounded by the map's size (see maze-sim.ts).

/** Points for each key that is a detour: an order to work out. */
const KEY_POINTS = 20;
/** Points for each junction on the walk: a choice to make. */
const JUNCTION_POINTS = 3;
/** Points for each dead end one can walk into: a wrong way to rule out. */
const DEAD_END_POINTS = 1;
/** Steps for one point: so few that the longest plain corridor stays easy. */
const STEPS_A_POINT = 8;
/** Where medium and hard begin: one key, and three on a large map. */
const CUTS = [20, 85] as const;

const plural = (n: number, one: string) =>
  `${n === 0 ? "no" : n} ${one}${n === 1 ? "" : "s"}`;

/**
 * An estimate of how hard the maze is. "unrated" for invalid data (a maze
 * with no way out too) and for a maze with a clock: nobody knows yet what gates
 * and hourglasses are worth. Never throws.
 */
export function rate(data: unknown): Rating | "unrated" {
  const maze = parseMaze(data);
  if (!maze || (data as MazeData).clock) return "unrated";
  // parseMaze takes only a maze with a way out.
  const moves = shortestWalk(maze) as string;
  const { w, h, walls, door, key } = maze;
  // Off the map is -1, which has no cell: not open. A door counts as open.
  const isOpen = (i: number) => walls[i] === false;
  const openBeside = (i: number) =>
    DIRS.map((dir) => beside(w, h, i, dir)).filter(isOpen);
  const ways = (i: number) => openBeside(i).length;
  // In a 2x2 square of open cells: a hall, where any way leads on, so its
  // cells are no junctions, however big it is.
  const inHall = (i: number) =>
    (["U", "D"] as const).some((dy) =>
      (["L", "R"] as const).some((dx) => {
        const a = beside(w, h, i, dy);
        const b = beside(w, h, i, dx);
        return isOpen(a) && isOpen(b) && isOpen(beside(w, h, a, dx));
      }),
    );

  // The cells the walk visits, each once however often it comes back.
  const visited = new Set([maze.start]);
  let at = maze.start;
  for (const dir of moves as Iterable<Dir>) {
    at = beside(w, h, at, dir);
    visited.add(at);
  }
  const junctions = [...visited].filter((i) => ways(i) > 2 && !inHall(i));
  // Every cell joined to the start: open cells walled off from it are only
  // decoration, no wrong way to take. (A Set also walks what is added to it.)
  const joined = new Set([maze.start]);
  for (const i of joined) for (const next of openBeside(i)) joined.add(next);
  // The start, the exit and a key are places to go, not dead ends.
  const deadEnds = [...joined].filter(
    (i) => ways(i) < 2 && i !== maze.start && i !== maze.exit && key[i] === -1,
  );
  // The keys the walk needs: one for each colour of door it goes through.
  const keys = new Set([...visited].map((i) => door[i]).filter((k) => k >= 0));
  // The detours among them: without its door the walk is shorter. A key that
  // lies on the way is none, and two keys on one trip are one: when that trip
  // is a loop, only without both doors.
  const isShorter = (opens: (k: number) => boolean) => {
    const opened = { ...maze, door: door.map((d) => (opens(d) ? -1 : d)) };
    return (shortestWalk(opened) as string).length < moves.length;
  };
  const alone = [...keys].filter((k) => isShorter((d) => d === k)).length;
  const detours = alone || Number(isShorter((d) => keys.has(d)));

  const score =
    KEY_POINTS * detours +
    JUNCTION_POINTS * junctions.length +
    DEAD_END_POINTS * deadEnds.length +
    moves.length / STEPS_A_POINT;
  const j = junctions.length;
  const k = keys.size;
  return rateBy(Math.round(score), CUTS, {
    en: `The shortest way takes ${plural(moves.length, "step")}, with ${plural(j, "junction")} and ${plural(k, "key")}`,
    vi: `Đường ngắn nhất dài ${moves.length} bước, ${j ? `có ${j}` : "không có"} ngã rẽ và ${k ? `cần ${k}` : "không cần"} chìa khóa`,
  });
}
