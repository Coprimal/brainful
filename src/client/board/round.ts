// The pure part of a round of questions (Rounds.tsx): where to go next.

/** The first question without an answer from `at` on, round the end; or null. */
export function nextOpen(
  answered: readonly boolean[],
  at: number,
): number | null {
  const order = answered.map((_, i) => (at + i) % answered.length);
  return order.find((i) => !answered[i]) ?? null;
}
