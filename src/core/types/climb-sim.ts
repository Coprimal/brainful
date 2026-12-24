import type { Dir } from "../iso.ts";
import type { VerifyResult } from "./common.ts";

// The rules of Step Up without zod, for `climb.ts` (after its schema parse),
// the search in `climb-solve.ts` and the client's view. One `step` serves all
// three, so what the board shows is what verify accepts.
//
// `ground` has a digit for each cell, its height in steps; `items` marks the
// start `S`, the flag `F` and the crates `B` (one step high). A move goes one
// cell: level, one step up, or down from any height. A crate on the walker's
// own level is pushed when the cell behind it is not higher than the crate's
// foot (it slides on, or falls onto what is there), otherwise it is climbed.
// No crate goes onto the flag's cell. The walker wins on the flag.

export const MAX_SIDE = 6;
export const MAX_HEIGHT = 3;
export const MAX_CRATES = 3;
export const MAX_MOVES = 2_000;
/** How much smaller than its cell a crate is on each side, as drawn. */
export const CRATE_INSET = 0.05;

export const DIRS = ["U", "D", "L", "R"] as const;
export type { Dir };

/** A level's `data` once it has passed `climb.ts`'s schema. */
export type ClimbData = { ground: string[]; items: string[] };

/** The fixed part of a level: cell i is (i % w, floor(i / w)). */
export type Board = {
  w: number;
  h: number;
  ground: number[];
  start: number;
  flag: number;
  /** Where the crates begin. */
  crates: number[];
};

/** A crate and the height of its foot. */
export type Crate = { cell: number; z: number };
/** A crate keeps its index for the whole game, so the view can follow it. */
export type State = { at: number; crates: readonly Crate[] };

export type Step =
  | { kind: "walk" | "up" | "down"; state: State }
  /** `crate`: the index of the one that moved. */
  | { kind: "push"; state: State; crate: number };
export type Refusal = { reason: "edge" | "too-high" };

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };

const isDir = (c: string): c is Dir => (DIRS as readonly string[]).includes(c);

/** The cell one step `dir` from `at`, or -1 off the board. */
export function beside({ w, h }: Board, at: number, dir: Dir): number {
  const x = (at % w) + DX[dir];
  const y = Math.floor(at / w) + DY[dir];
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}

/** How high one stands on `cell`: its ground and the crates on it. */
export function heightOf(board: Board, state: State, cell: number): number {
  let z = board.ground[cell] ?? 0;
  for (const c of state.crates) if (c.cell === cell) z++;
  return z;
}

/** One move, or why it can't be made. Never mutates `state`. */
export function step(board: Board, state: State, dir: Dir): Step | Refusal {
  const to = beside(board, state.at, dir);
  if (to < 0) return { reason: "edge" };
  const from = heightOf(board, state, state.at);
  const top = heightOf(board, state, to);
  if (top > from + 1) return { reason: "too-high" };
  if (top === from + 1) {
    // Its foot on the walker's level, and nothing on it: `top` says so.
    const crate = state.crates.findIndex((c) => c.cell === to && c.z === from);
    const next = beside(board, to, dir);
    if (crate >= 0 && next >= 0 && next !== board.flag) {
      const z = heightOf(board, state, next);
      if (z <= from) {
        const crates = state.crates.map((c, i) =>
          i === crate ? { cell: next, z } : c,
        );
        return { kind: "push", state: { at: to, crates }, crate };
      }
    }
  }
  return {
    kind: top > from ? "up" : top < from ? "down" : "walk",
    state: { at: to, crates: state.crates },
  };
}

/** The walker and the crates where the level puts them. */
export const startOf = (board: Board): State => ({
  at: board.start,
  crates: board.crates.map((cell) => ({ cell, z: board.ground[cell] ?? 0 })),
});

export const isSolved = (board: Board, state: State): boolean =>
  state.at === board.flag;

/** Whether the flag can be reached without moving a crate. */
function needsNoPush(board: Board): boolean {
  const start = startOf(board);
  const seen = new Set([start.at]);
  for (const at of seen) {
    if (at === board.flag) return true;
    for (const dir of DIRS) {
      const r = step(board, { at, crates: start.crates }, dir);
      if ("state" in r && r.kind !== "push") seen.add(r.state.at);
    }
  }
  return false;
}

const boardOf = ({ ground, items }: ClimbData): Board => {
  const cells = [...items.join("")];
  return {
    w: ground[0]?.length ?? 0,
    h: ground.length,
    ground: [...ground.join("")].map(Number),
    start: cells.indexOf("S"),
    flag: cells.indexOf("F"),
    crates: cells.flatMap((c, i) => (c === "B" ? [i] : [])),
  };
};

/**
 * Why `data` is not a playable level, or undefined when it is. It does not say
 * whether the level can be solved, only that it takes a push. Cheap: it runs
 * at every verify. Never throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { ground, items } = data as Record<string, unknown>;
  const maps = [ground, items];
  for (const rows of maps) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_SIDE) {
      return "size";
    }
    if (!rows.every((r) => typeof r === "string")) return "not-text";
  }
  const [g, t] = maps as [string[], string[]];
  const w = (g[0] as string).length;
  if (w < 1 || w > MAX_SIDE || t.length !== g.length) return "size";
  if ([...g, ...t].some((r) => r.length !== w)) return "not-rectangular";
  if (!g.every((r) => /^[0-3]*$/.test(r))) return "bad-height";
  const text = t.join("");
  if (!/^[SFB.]*$/.test(text)) return "bad-character";
  const count = (char: string) => text.split(char).length - 1;
  if (count("S") !== 1) return "starts";
  if (count("F") !== 1) return "flags";
  if (count("B") < 1) return "no-crate";
  if (count("B") > MAX_CRATES) return "too-many-crates";
  if (needsNoPush(boardOf({ ground: g, items: t }))) return "needs-no-push";
  return undefined;
}

/** The board of a valid level, or null (see `levelProblem`). */
export function parseBoard(data: unknown): Board | null {
  return levelProblem(data) === undefined ? boardOf(data as ClimbData) : null;
}

/** The states of a play, the start first; `reason`: why it stops early. */
export function replay(
  board: Board,
  moves: string,
): { states: State[]; reason?: string } {
  let state = startOf(board);
  const states = [state];
  for (const c of moves) {
    if (!isDir(c)) return { states, reason: "invalid-submission" };
    const r = step(board, state, c);
    if ("reason" in r) return { states, reason: r.reason };
    state = r.state;
    states.push(state);
  }
  return { states };
}

/** `verify` after parsing. Legal moves after the win are fine if it ends won. */
export function check(board: Board, moves: string): VerifyResult {
  if (moves.length > MAX_MOVES) return { ok: false, reason: "too-many-moves" };
  const { states, reason } = replay(board, moves);
  if (reason !== undefined) return { ok: false, reason };
  return isSolved(board, states[states.length - 1] as State)
    ? { ok: true }
    : { ok: false, reason: "not-solved" };
}
