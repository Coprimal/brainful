import type { FlagsData, Question } from "../../../core/types/flags-sim.ts";

// The pure part of the flags board: whose turn it is, and what a hint does.
// No DOM, no i18n.

/** Places in the level's list: still to come, the one asked first; and done. */
export type Round = { queue: readonly number[]; done: readonly number[] };

export const startOf = (d: FlagsData): Round => ({
  queue: d.questions.map((_, i) => i),
  done: [],
});

/** Right: the country is done. Wrong: it comes back at the end. */
export function answered(r: Round, right: boolean): Round {
  const [now, ...rest] = r.queue;
  if (now === undefined) return r;
  return right
    ? { queue: rest, done: [...r.done, now] }
    : { queue: [...rest, now], done: r.done };
}

/** Back to the last country picked right, or null before the first one. */
export function undone(r: Round): Round | null {
  const last = r.done.at(-1);
  if (last === undefined) return null;
  return { queue: [last, ...r.queue], done: r.done.slice(0, -1) };
}

export const questionOf = (d: FlagsData, r: Round): Question | undefined =>
  d.questions[r.queue[0] ?? -1];

/** What the round has come to: only right picks are ever done. */
export const picksOf = (d: FlagsData, r: Round): string[] =>
  d.questions.map((q, i) => (r.done.includes(i) ? q.ask : ""));

/** `list` in random order; `random` as Math.random. */
export function shuffled<T>(list: readonly T[], random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** The first hint on a country leaves two answers, the second picks one. */
export const nextHint = (
  q: Question,
  struck: readonly string[],
): { strike: string[] } | { pick: string } =>
  struck.length === 0 ? { strike: q.others.slice(1) } : { pick: q.ask };

/** Where an arrow key leads among the answers, `cols` in a row; null for any
 * other key. It stays at the rim. */
export function moveTo(at: number, key: string, n: number, cols: number) {
  const across = { ArrowLeft: -1, ArrowRight: 1 }[key];
  const down = { ArrowUp: -1, ArrowDown: 1 }[key];
  if (across === undefined && down === undefined) return null;
  const col = (at % cols) + (across ?? 0);
  const to = at + (across ?? 0) + (down ?? 0) * cols;
  return col < 0 || col >= cols || to < 0 || to >= n ? at : to;
}
