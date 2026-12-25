import type { VerifyResult } from "./types/common.ts";

// Solids made of small pieces whose layers turn, each side to become one
// color: positions, turns and the shortest way back, whatever the solid's
// shape. No zod, no DOM.
//
// A position is a string with one letter for each sticker, in the order of
// the solid's places. A turn's name ends in `+` for clockwise, as seen from
// the end of its axis, or `-` for back.

export type Turn = `${string}${"+" | "-"}`;
export type Solid = {
  /** The side each place is on, from 0. */
  sideOf: readonly number[];
  /** Each turn: where every place gets its sticker from. */
  turns: ReadonlyMap<string, readonly number[]>;
  /** Each side in a color of its own: `a` on side 0, and so on. */
  solved: string;
};

/** Turns taken by one submission, and one play. */
export const MAX_TURNS = 2000;

export const backOf = (turn: Turn): Turn =>
  `${turn.slice(0, -1)}${turn.endsWith("+") ? "-" : "+"}`;

/** The position after one turn of the solid. */
export function after({ turns }: Solid, s: string, turn: string): string {
  let next = "";
  for (const from of turns.get(turn) ?? []) next += s[from];
  return next;
}

/** How many sides show one color only, and how many sides there are. */
export function sidesDone({ sideOf }: Solid, s: string) {
  const colors: Set<string>[] = [];
  sideOf.forEach((side, i) => {
    colors[side] ??= new Set();
    colors[side].add(s[i] ?? "");
  });
  return { done: colors.filter((c) => c.size === 1).length, of: colors.length };
}

/** Whether every side has one color, however the solid lies. */
export function isSolved(solid: Solid, s: string): boolean {
  const { done, of } = sidesDone(solid, s);
  return done === of;
}

/** Whether the turns solve it. The first fault wins. */
export function check(
  solid: Solid,
  start: string,
  moves: readonly string[],
): VerifyResult {
  let s = start;
  for (const m of moves) {
    if (!solid.turns.has(m)) return { ok: false, reason: "not-a-move" };
    s = after(solid, s, m);
  }
  return isSolved(solid, s)
    ? { ok: true }
    : { ok: false, reason: "not-solved" };
}

/** Where turns lead, for the search: `after` with the colors named anew. */
export type Search = {
  turns: readonly Turn[];
  /** The position after a turn; taking the turn back must lead home again. */
  after: (s: string, turn: Turn) => string;
};

/**
 * The fewest turns from one position to another, searched from both ends, or
 * null when it takes more than `cap`.
 */
export function shortestTurns(
  { turns, after: step }: Search,
  from: string,
  to: string,
  cap: number,
): Turn[] | null {
  if (from === to) return [];
  // Each position met, with the turn toward the end it was found from.
  type Met = Map<string, { s: string; turn: Turn } | null>;
  const start: Met = new Map([[from, null]]);
  const end: Met = new Map([[to, null]]);
  const wayFrom = (met: Met, s: string) => {
    const way: Turn[] = [];
    for (let c = met.get(s); c; c = met.get(c.s)) way.push(c.turn);
    return way;
  };
  let edges = { start: [from], end: [to] };
  for (let far = 1; far <= cap; far++) {
    const isStart = edges.start.length <= edges.end.length;
    const [own, other] = isStart ? [start, end] : [end, start];
    const next: string[] = [];
    for (const s of isStart ? edges.start : edges.end)
      for (const turn of turns) {
        const q = step(s, turn);
        if (own.has(q)) continue;
        own.set(q, { s, turn: backOf(turn) });
        if (other.has(q))
          return [
            ...wayFrom(start, q).reverse().map(backOf),
            ...wayFrom(end, q),
          ];
        next.push(q);
      }
    edges = isStart ? { ...edges, start: next } : { ...edges, end: next };
  }
  return null;
}
