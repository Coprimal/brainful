import type { VerifyResult } from "./common.ts";

// The rules of Light Beam: pillars carry bent tubes and mirrors on three
// levels, a tap turns a whole pillar, and the light has to reach every crystal.
// Pure, no zod, so the client can use it.

export const MIN_SIDE = 3;
export const MAX_SIDE = 5;
export const LEVELS = 3;
/** A level's height in steps: as the board draws it. */
export const LEVEL_STEPS = 1.2;
export const MAX_PILLARS = 6;
export const MAX_CRYSTALS = 3;

/** Where light goes: along the grid, up (`A`) or down (`B`). */
export type Go = "N" | "E" | "S" | "W" | "A" | "B";
/** The sides in the order of a quarter turn clockwise, seen from above. */
export const SIDES = ["N", "E", "S", "W"] as const;
export type Side = (typeof SIDES)[number];

/**
 * How a piece bends the light: `t` twice on its level, side by side, `u` once
 * from a side up, `d` once from a side down.
 */
export type Bend = "t" | "u" | "d";
/**
 * What a pillar carries on a level: a tube, or in capitals a mirror, which
 * bends the light the same way; `.` nothing. There is no mirror for `d`: its
 * glass would never be turned to us.
 */
export type Piece = Bend | "T" | "U" | ".";

export const bendOf = (piece: Piece): Bend | null =>
  piece === "." ? null : (piece.toLowerCase() as Bend);
export const isMirror = (piece: Piece): boolean =>
  piece === "T" || piece === "U";

export type Cell = { x: number; y: number; z: number };

/** A level's `data` once it has passed `beam.ts`'s schema. */
export type BeamData = {
  /** Cells along each side of the floor. */
  n: number;
  /** From W or E it comes in along row `at`, from N or S along column `at`. */
  light: { side: Side; at: number; z: number };
  pillars: {
    x: number;
    y: number;
    /** From the bottom up. */
    pieces: string;
    /** How far each piece is turned against its pillar, in quarters. */
    turns: number[];
    /** How far the pillar is turned at the start. */
    start: number;
  }[];
  crystals: Cell[];
};

export type Board = BeamData;

/** How far every pillar is turned, 0 to 3, in the order of the level. */
export type Setting = readonly number[];

export const WAY: Record<Go, readonly [number, number, number]> = {
  N: [0, -1, 0],
  E: [1, 0, 0],
  S: [0, 1, 0],
  W: [-1, 0, 0],
  A: [0, 0, 1],
  B: [0, 0, -1],
};

export const BACK: Record<Go, Go> = {
  N: "S",
  S: "N",
  E: "W",
  W: "E",
  A: "B",
  B: "A",
};

/** The two sides each bend of a piece joins, turned by `dir` quarters. */
export function joins(piece: Piece, dir: number): [Go, Go][] {
  const bend = bendOf(piece);
  if (!bend) return [];
  if (bend !== "t") return [[SIDES[dir % 4] as Side, bend === "u" ? "A" : "B"]];
  return dir % 2
    ? [
        ["W", "S"],
        ["E", "N"],
      ]
    : [
        ["W", "N"],
        ["E", "S"],
      ];
}

/** Where light that goes `go` comes out of a piece; null: it stops there. */
export function through(piece: Piece, dir: number, go: Go): Go | null {
  if (piece === ".") return go;
  const from = BACK[go];
  for (const [a, b] of joins(piece, dir)) {
    if (a === from) return b;
    if (b === from) return a;
  }
  return null;
}

/** Light in one cell: where it was going, and where it goes on (or stops). */
export type Ray = Cell & { from: Go; to: Go | null; pillar: number };

/** No way is longer: every cell in all six directions. */
const MAX_WAY = MAX_SIDE * MAX_SIDE * LEVELS * 6;

const isInside = (n: number, { x, y, z }: Cell) =>
  x >= 0 && y >= 0 && z >= 0 && x < n && y < n && z < LEVELS;

/** The way of the light, cell by cell, until it stops or leaves the board. */
export function trace(board: Board, setting: Setting): Ray[] {
  const { n, light, pillars } = board;
  let go: Go = BACK[light.side];
  const { at, z } = light;
  const far = n - 1;
  let cell: Cell =
    go === "E" || go === "W"
      ? { x: go === "E" ? 0 : far, y: at, z }
      : { x: at, y: go === "S" ? 0 : far, z };
  const out: Ray[] = [];
  while (isInside(n, cell) && out.length < MAX_WAY) {
    const { x, y, z: level } = cell;
    const pillar = pillars.findIndex((p) => p.x === x && p.y === y);
    const p = pillars[pillar];
    const to: Go | null = p
      ? through(
          (p.pieces[level] ?? ".") as Piece,
          (setting[pillar] ?? 0) + (p.turns[level] ?? 0),
          go,
        )
      : go;
    out.push({ ...cell, from: go, to, pillar });
    if (!to) break;
    const [dx, dy, dz] = WAY[to];
    cell = { x: x + dx, y: y + dy, z: level + dz };
    go = to;
  }
  return out;
}

/** Which crystals the light reaches. */
export const litOf = (board: Board, rays: readonly Ray[]): boolean[] =>
  board.crystals.map((c) =>
    rays.some((r) => r.x === c.x && r.y === c.y && r.z === c.z),
  );

export const isSolved = (board: Board, setting: Setting): boolean =>
  litOf(board, trace(board, setting)).every(Boolean);

export const startOf = (board: Board): number[] =>
  board.pillars.map((p) => p.start);

/** One quarter further, clockwise seen from above. */
export const turned = (setting: Setting, pillar: number): number[] =>
  setting.map((q, i) => (i === pillar ? (q + 1) % 4 : q));

/** Every setting that lights all crystals; at most 4^6 are tried. */
export function solved(board: Board): number[][] {
  const out: number[][] = [];
  const count = 4 ** board.pillars.length;
  for (let k = 0; k < count; k++) {
    const setting = board.pillars.map((_, i) => (k >> (2 * i)) & 3);
    if (isSolved(board, setting)) out.push(setting);
  }
  return out;
}

/** The solution that is the fewest taps away, or null when there is none. */
export function nearest(board: Board, from: Setting): number[] | null {
  let best: number[] | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const to of solved(board)) {
    const taps = to.reduce((s, q, i) => s + ((q - (from[i] ?? 0) + 4) % 4), 0);
    if (taps < least) [best, least] = [to, taps];
  }
  return best;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Why `data` is not a playable level, or undefined when it is. Whether it has
 * a solution is not asked here. Never throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (!isRecord(data)) return "not-an-object";
  const { n, light, pillars, crystals } = data;
  if (!Number.isInteger(n) || Number(n) < MIN_SIDE || Number(n) > MAX_SIDE)
    return "size";
  const isTo = (v: unknown, end: number) =>
    Number.isInteger(v) && Number(v) >= 0 && Number(v) < end;
  const side = Number(n);
  if (
    !isRecord(light) ||
    !SIDES.includes(light.side as Side) ||
    !isTo(light.at, side) ||
    !isTo(light.z, LEVELS)
  )
    return "bad-light";
  if (
    !Array.isArray(pillars) ||
    pillars.length < 1 ||
    pillars.length > MAX_PILLARS
  )
    return "pillars";
  const used = new Set<string>();
  for (const p of pillars) {
    if (!isRecord(p) || !isTo(p.x, side) || !isTo(p.y, side))
      return "bad-pillar";
    const { pieces, turns } = p;
    if (typeof pieces !== "string" || !/^[tudTU.]{3}$/.test(pieces))
      return "bad-piece";
    if (pieces === "...") return "empty-pillar";
    if (!isTo(p.start, 4) || !Array.isArray(turns) || turns.length !== LEVELS)
      return "bad-turn";
    if (!turns.every((q, z) => isTo(q, pieces[z] === "." ? 1 : 4)))
      return "bad-turn";
    const key = `${p.x},${p.y}`;
    if (used.has(key)) return "same-place";
    used.add(key);
  }
  if (
    !Array.isArray(crystals) ||
    crystals.length < 1 ||
    crystals.length > MAX_CRYSTALS
  )
    return "crystals";
  for (const c of crystals) {
    if (!isRecord(c) || !isTo(c.x, side) || !isTo(c.y, side))
      return "bad-crystal";
    if (!isTo(c.z, LEVELS)) return "bad-crystal";
    if (used.has(`${c.x},${c.y}`)) return "same-place";
    const key = `${c.x},${c.y},${c.z}`;
    if (used.has(key)) return "same-place";
    used.add(key);
  }
  const board = data as Board;
  if (isSolved(board, startOf(board))) return "solved-at-start";
  return undefined;
}

/** The board of a valid level, or null (see `levelProblem`). */
export const parseBoard = (data: unknown): Board | null =>
  levelProblem(data) === undefined ? (data as Board) : null;

/** Whether a submission's setting lights every crystal; untrusted input. */
export function check(board: Board, turns: unknown): VerifyResult {
  if (
    !Array.isArray(turns) ||
    turns.length !== board.pillars.length ||
    !turns.every((q) => Number.isInteger(q) && q >= 0 && q < 4)
  )
    return { ok: false, reason: "invalid-submission" };
  return isSolved(board, turns)
    ? { ok: true }
    : { ok: false, reason: "crystal-dark" };
}
