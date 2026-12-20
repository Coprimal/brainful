import type { VerifyResult } from "./common.ts";

// The rules of the trail type: one path through every cell, meeting the
// numbered clues in order. Pure, no zod, never throws.

export const MIN_SIDE = 3;
export const MAX_SIDE = 8;

export type Clue = { x: number; y: number; n: number };
export type Wall = { x: number; y: number; side: "r" | "d" };
export type TrailData = {
  w: number;
  h: number;
  clues: Clue[];
  walls?: Wall[] | undefined;
};
export type Cell = [number, number];

const isInt = (v: unknown): v is number => Number.isInteger(v);

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const d = (data ?? {}) as Partial<Record<string, unknown>>;
  const { w, h, clues, walls } = d;
  if (!isInt(w) || !isInt(h)) return "size must be integers";
  if (w < MIN_SIDE || w > MAX_SIDE || h < MIN_SIDE || h > MAX_SIDE)
    return `size must be ${MIN_SIDE}..${MAX_SIDE}`;
  if (!Array.isArray(clues) || clues.length < 2) return "need at least 2 clues";
  const seen = new Set<string>();
  const nums = new Set<number>();
  for (const c of clues as Partial<Clue>[]) {
    if (!c || !isInt(c.x) || !isInt(c.y) || !isInt(c.n)) return "bad clue";
    if (c.x < 0 || c.x >= w || c.y < 0 || c.y >= h) return "clue out of range";
    const key = `${c.x},${c.y}`;
    if (seen.has(key)) return "two clues on one cell";
    seen.add(key);
    nums.add(c.n);
  }
  for (let n = 1; n <= clues.length; n++)
    if (!nums.has(n)) return "clue numbers must be exactly 1..k";
  if (walls === undefined) return undefined;
  if (!Array.isArray(walls)) return "bad walls";
  const wallKeys = new Set<string>();
  for (const k of walls as Partial<Wall>[]) {
    if (!k || !isInt(k.x) || !isInt(k.y)) return "bad wall";
    if (k.side !== "r" && k.side !== "d") return "bad wall side";
    if (k.x < 0 || k.y < 0 || k.x >= w || k.y >= h) return "wall out of range";
    if (k.side === "r" && k.x + 1 >= w) return "wall out of range";
    if (k.side === "d" && k.y + 1 >= h) return "wall out of range";
    const key = `${k.x},${k.y},${k.side}`;
    if (wallKeys.has(key)) return "duplicate wall";
    wallKeys.add(key);
  }
  return undefined;
}

/** Whether a wall sits between two orthogonally adjacent cells. */
export function blocked(data: TrailData, a: Cell, b: Cell): boolean {
  const [x, y] = [Math.min(a[0], b[0]), Math.min(a[1], b[1])];
  const side = a[0] === b[0] ? "d" : "r";
  return (data.walls ?? []).some(
    (k) => k.x === x && k.y === y && k.side === side,
  );
}

/** Check a submitted path against a level. Never throws. */
export function check(data: TrailData, path: unknown): VerifyResult {
  const { w, h } = data;
  const k = data.clues.length;
  if (!Array.isArray(path) || path.length === 0)
    return { ok: false, reason: "bad-start" };
  if (path.length > w * h) return { ok: false, reason: "revisit" };
  const clueAt = new Map(data.clues.map((c) => [`${c.x},${c.y}`, c.n]));
  const seen = new Set<string>();
  let prev: Cell | undefined;
  let next = 1;
  for (const p of path as unknown[]) {
    if (!Array.isArray(p) || p.length !== 2) {
      return { ok: false, reason: "not-adjacent" };
    }
    const [x, y] = p as unknown[];
    if (!isInt(x) || !isInt(y) || x < 0 || x >= w || y < 0 || y >= h)
      return { ok: false, reason: "not-adjacent" };
    const cell: Cell = [x, y];
    const key = `${x},${y}`;
    const n = clueAt.get(key);
    if (!prev) {
      if (n !== 1) return { ok: false, reason: "bad-start" };
    } else {
      if (Math.abs(x - prev[0]) + Math.abs(y - prev[1]) !== 1)
        return { ok: false, reason: "not-adjacent" };
      if (blocked(data, prev, cell)) return { ok: false, reason: "wall" };
      if (seen.has(key)) return { ok: false, reason: "revisit" };
      if (n !== undefined && n !== next + 1)
        return { ok: false, reason: "clue-order" };
    }
    if (n !== undefined) next = n;
    seen.add(key);
    prev = cell;
  }
  if (seen.size < w * h) return { ok: false, reason: "cells-left" };
  if (next !== k) return { ok: false, reason: "bad-end" };
  const last = path[path.length - 1] as Cell;
  if (clueAt.get(`${last[0]},${last[1]}`) !== k)
    return { ok: false, reason: "bad-end" };
  return { ok: true };
}
