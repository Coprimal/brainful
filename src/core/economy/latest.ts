import { isDay, utcDay } from "../day.ts";
import type { Badge, PlayerState } from "./badges.ts";

// When a badge was earned is stored nowhere: it is worked out from the times of
// the solves and of the ledger. Every count only grows, so the moment it
// reached its goal can be searched for.

type TimedState = PlayerState & {
  solves: Readonly<Record<string, { at: number }>>;
};

export type DatedBadge = {
  badge: Badge;
  /** Undefined: not known, for favorites and shares have no time. */
  at?: number;
};

/**
 * `earned` (badges the player has), the latest first, the undated ones last;
 * only the first `limit` of them, which is much less work.
 */
export function byLatest(
  state: TimedState,
  earned: readonly Badge[],
  limit = Number.POSITIVE_INFINITY,
): DatedBadge[] {
  // Of a level solved again only the day is known: noon is on that day in
  // nearly every time zone.
  const daySolves = Object.entries(state.daySolves).flatMap(([day, ids]) =>
    isDay(day)
      ? ids.map((id) => {
          const first = state.solves[id]?.at;
          const at =
            first !== undefined && utcDay(first) === day
              ? first
              : Date.parse(`${day}T12:00:00Z`);
          return { day, id, at };
        })
      : [],
  );
  const solves = Object.entries(state.solves);
  const times = [
    ...new Set(
      [...daySolves, ...state.ledger, ...solves.map(([, s]) => s)].map(
        ({ at }) => at,
      ),
    ),
  ].sort((a, b) => a - b);

  /** The game after the first `n` of the times. */
  const after = (n: number): PlayerState => {
    const now = times[n - 1] ?? Number.NEGATIVE_INFINITY;
    const days: Record<string, string[]> = {};
    for (const { day, id, at } of daySolves) {
      if (at > now) continue;
      days[day] ??= [];
      days[day].push(id);
    }
    return {
      ...state,
      solves: Object.fromEntries(solves.filter(([, s]) => s.at <= now)),
      daySolves: days,
      ledger: state.ledger.filter((e) => e.at <= now),
      today: n > 0 ? utcDay(now) : state.today,
    };
  };

  const dated: DatedBadge[] = [];
  /** Adds the badges of `list`, all earned after `from` and by `to` times. */
  const visit = (from: number, to: number, list: readonly Badge[]) => {
    if (list.length === 0 || dated.length >= limit) return;
    if (to - from <= 1) {
      dated.push(...list.map((badge) => ({ badge, at: times[to - 1] })));
      return;
    }
    const middle = (from + to) >> 1;
    const then = after(middle);
    const had = new Set(list.filter((b) => b.count(then) >= b.goal));
    visit(
      middle,
      to,
      list.filter((b) => !had.has(b)),
    );
    visit(from, middle, [...had]);
  };
  const start = after(0);
  const undated = earned.filter((b) => b.count(start) >= b.goal);
  visit(
    0,
    times.length,
    earned.filter((b) => !undated.includes(b)),
  );
  return [...dated, ...undated.map((badge) => ({ badge }))].slice(0, limit);
}
