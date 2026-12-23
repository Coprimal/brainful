import {
  type CardsData,
  check,
  has,
  holds,
  levelProblem,
  PICKED,
  type Rule,
} from "./cards-sim.ts";

// The search for the four cards. It needs no budget: 16 cards have 1,820 sets
// of four.

/** Every set of four cards that keeps all rules, up to `limit` of them. */
export function solutions(d: CardsData, limit = Infinity): number[][] {
  const out: number[][] = [];
  const n = d.cards.length;
  for (let a = 1; a <= n; a++)
    for (let b = a + 1; b <= n; b++)
      for (let c = b + 1; c <= n; c++)
        for (let e = c + 1; e <= n; e++) {
          const pick = [a, b, c, e];
          if (!d.rules.every((rule) => holds(d.cards, rule, pick))) continue;
          out.push(pick);
          if (out.length >= limit) return out;
        }
  return out;
}

export function unique(data: unknown): "unique" | "none" | "multiple" {
  if (levelProblem(data)) return "none";
  const found = solutions(data as CardsData, 2).length;
  return found === 0 ? "none" : found === 1 ? "unique" : "multiple";
}

/** The cards that can still lie in each of the four places. */
type Places = number[][];

/** What one rule says about the places, by a look that needs no second rule
 * and no trying out. */
function look(d: CardsData, rule: Rule, places: Places): Places {
  const only = (i: number, keep: (n: number) => boolean) =>
    places.map((at, k) => (k === i ? at.filter(keep) : at));
  const known = (i: number) => {
    const at = places[i] ?? [];
    return at.length === 1 ? at[0] : undefined;
  };
  switch (rule.kind) {
    case "at":
      return only(rule.i - 1, (n) => has(d.cards, n, rule.is));
    case "span": {
      // One end is known, and so the other
      const [low, high] = [known(0), known(PICKED - 1)];
      if (low !== undefined) return only(PICKED - 1, (n) => n - low === rule.n);
      if (high !== undefined) return only(0, (n) => high - n === rule.n);
      return places;
    }
    case "sum": {
      // Three are known, and so the last one
      const open = places.findIndex((at) => at.length !== 1);
      const rest = places.reduce((s, _, i) => s + (known(i) ?? 0), 0);
      const others = places.filter((at) => at.length !== 1).length;
      return others === 1 ? only(open, (n) => rest + n === rule.n) : places;
    }
    case "count": {
      // Enough cards have it, so no other one does; or all that can must
      const yes = (n: number) => has(d.cards, n, rule.of);
      const sure = places.filter((at) => at.every(yes)).length;
      const maybe = places.filter((at) => at.some(yes)).length;
      if (sure === rule.n)
        return places.map((at) =>
          at.every(yes) ? at : at.filter((n) => !yes(n)),
        );
      if (maybe === rule.n)
        return places.map((at) => (at.some(yes) ? at.filter(yes) : at));
      return places;
    }
  }
}

/** The cards left in each place by looking at one rule at a time, again and
 * again; the places rise from low to high. */
export function lookedAt(d: CardsData): Places {
  let places: Places = Array.from({ length: PICKED }, () =>
    d.cards.map((_, i) => i + 1),
  );
  const size = (p: Places) => p.reduce((s, at) => s + at.length, 0);
  for (;;) {
    const before = size(places);
    for (const rule of d.rules) places = look(d, rule, places);
    for (let i = 1; i < PICKED; i++) {
      const low = Math.min(...(places[i - 1] ?? []));
      places = places.map((at, k) =>
        k === i ? at.filter((n) => n > low) : at,
      );
    }
    for (let i = PICKED - 2; i >= 0; i--) {
      const high = Math.max(...(places[i + 1] ?? []));
      places = places.map((at, k) =>
        k === i ? at.filter((n) => n < high) : at,
      );
    }
    if (size(places) === before) return places;
  }
}

/** Whether looking at one rule at a time finds all four cards. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as CardsData;
  const places = lookedAt(d);
  return places.every((at) => at.length === 1) && check(d, places.flat()).ok;
}
