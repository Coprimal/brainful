// The shortest way between two arrangements of a small board, for the types
// whose every arrangement can be looked at. No zod, no DOM.

/** The fewest moves from `from` to `goal`, or null when there is no way. It
 * looks at every arrangement at most once, so the caller bounds the board. */
export function shortestWay<M>(
  from: string,
  goal: string,
  ways: (s: string) => readonly M[],
  after: (s: string, m: M) => string,
): M[] | null {
  const came = new Map<string, { s: string; m: M } | null>([[from, null]]);
  let edge = [from];
  while (edge.length > 0 && !came.has(goal)) {
    const next: string[] = [];
    for (const s of edge)
      for (const m of ways(s)) {
        const q = after(s, m);
        if (came.has(q)) continue;
        came.set(q, { s, m });
        next.push(q);
      }
    edge = next;
  }
  if (!came.has(goal)) return null;
  const way: M[] = [];
  for (let c = came.get(goal); c; c = came.get(c.s)) way.unshift(c.m);
  return way;
}
