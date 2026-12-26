import { beside, DIRS, MAX_SIDE, type Room } from "../room.ts";

// The rules of Past Self, without zod so that the client shares them.
//
// One walks from the start, goes back to the start of time and walks again,
// beside the selves of the rounds before. Every self is on the start at tick
// 0, a tick is a step or a wait, and all move at once. A past self does its
// ticks again and then stands for ever where it ended. A step into a door
// needs somebody on its plate, or in that very door, before the step. A self
// sees only what it and earlier selves press, as later ones did not exist yet;
// so nothing can block a past walk. Selves walk through each other. Won when
// the play ends with the current self on the flag.
//
// A level is a text map, one string for each row: `.` floor, `#` a wall, `S`
// the start, `F` the flag, `a` to `c` a plate, `A` to `C` a door of that plate.

/** Most ticks of one self. */
export const MAX_TICKS = 100;
/** Most selves of a level. */
export const MAX_SELVES = 3;

const CHARS = /^[.#SFa-cA-C]*$/;
const PLATES = ["a", "b", "c"];

/** A level's `data` once it has passed the schema. */
export type EchoData = { rows: string[]; selves: 2 | 3 };

/** What stays: cell i is (i % w, floor(i / w)), `cells` as in the map. */
export type Place = Pick<Room, "w" | "h" | "start" | "flag"> & {
  cells: string[];
  /** How many selves there may be, the current one included. */
  selves: number;
};

/** The cell of one self at each tick, the start first. */
export type Walk = readonly number[];

/** The walks of the past selves, the first self first, and the current one. */
export type Play = { past: readonly Walk[]; walk: Walk };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { rows, selves } = data as Record<string, unknown>;
  if (selves !== 2 && selves !== MAX_SELVES) return "selves";
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_SIDE) {
    return "size";
  }
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < 1 || w > MAX_SIDE) return "size";
  if (rows.some((r) => r.length !== w)) return "not-rectangular";
  const text = rows.join("");
  if (!CHARS.test(text)) return "bad-character";
  const count = (char: string) => text.split(char).length - 1;
  if (count("S") !== 1) return "starts";
  if (count("F") !== 1) return "flags";
  if (!PLATES.some((p) => count(p) > 0)) return "no-plate";
  for (const plate of PLATES) {
    const [plates, doors] = [count(plate), count(plate.toUpperCase())];
    if (plates > 1) return "two-plates-of-a-letter";
    if (doors > 2) return "too-many-doors";
    if (plates === 0 && doors > 0) return "door-without-plate";
    if (plates > 0 && doors === 0) return "plate-without-door";
  }
  return undefined;
}

/** The place of a level, or null (see `levelProblem`). */
export function parsePlace(data: unknown): Place | null {
  if (levelProblem(data) !== undefined) return null;
  const { rows, selves } = data as EchoData;
  const cells = [...rows.join("")];
  return {
    w: (rows[0] as string).length,
    h: rows.length,
    cells,
    start: cells.indexOf("S"),
    flag: cells.indexOf("F"),
    selves,
  };
}

/** The play before its first move. */
export const startOf = ({ start }: Pick<Place, "start">): Play => ({
  past: [],
  walk: [start],
});

/** The clock: how many ticks the current self has had. */
export const tickOf = ({ walk }: Play): number => walk.length - 1;

/** Where a self is at tick `t`; after its last tick it stands there for ever. */
export const cellAt = (walk: Walk, t: number): number =>
  walk[Math.min(t, walk.length - 1)] as number;

/** Where every self is at tick `t`, the first self first, the current one last. */
export const cellsAt = (play: Play, t = tickOf(play)): number[] =>
  [...play.past, play.walk].map((walk) => cellAt(walk, t));

export const isDoor = ({ cells }: Pick<Place, "cells">, cell: number) =>
  /[A-C]/.test(cells[cell] ?? "");

/**
 * Whether the door at cell `door` lets a self in now. `cells`: where that self
 * and all earlier ones are, never a later one; `cellsAt` for the current self.
 */
export function isOpen(
  place: Pick<Place, "cells">,
  cells: readonly number[],
  door: number,
): boolean {
  const plate = place.cells[door]?.toLowerCase();
  return cells.some((c) => c === door || place.cells[c] === plate);
}

/** `wall` is the edge too; `ticks`, `selves`: no more of them. */
export type Refusal = "wall" | "door" | "ticks" | "selves";

/**
 * One letter of a play, or why it can't be: `U D L R` step, `W` waits a tick,
 * `B` goes back to the start of time.
 */
export function step(
  place: Place,
  play: Play,
  letter: string,
): { play: Play } | { reason: Refusal } {
  const { past, walk } = play;
  if (letter === "B") {
    if (past.length + 1 >= place.selves) return { reason: "selves" };
    return { play: { past: [...past, walk], walk: [place.start] } };
  }
  const at = cellAt(walk, tickOf(play));
  const dir = DIRS.find((d) => d === letter);
  const to = dir ? beside(place, at, dir) : at;
  if (to < 0 || place.cells[to] === "#") return { reason: "wall" };
  if (to !== at && isDoor(place, to) && !isOpen(place, cellsAt(play), to))
    return { reason: "door" };
  if (tickOf(play) >= MAX_TICKS) return { reason: "ticks" };
  return { play: { past, walk: [...walk, to] } };
}

/**
 * The play after `moves`, a string of the letters above; it ends before the
 * first refused one.
 */
export function replay(
  place: Place,
  moves: string,
): { play: Play; isLegal: boolean } {
  let play = startOf(place);
  for (const letter of moves) {
    const r = step(place, play, letter);
    if ("reason" in r) return { play, isLegal: false };
    play = r.play;
  }
  return { play, isLegal: true };
}

/** Whether a play that ends here has won. */
export const isWon = ({ flag }: Pick<Place, "flag">, play: Play): boolean =>
  cellAt(play.walk, tickOf(play)) === flag;
