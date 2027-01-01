import { isDay, utcDay } from "../day.ts";
import { type Badge, type PlayerState, tallyOf } from "./badges.ts";
import { freezeDays, streakOf } from "./streak.ts";

// When a badge was earned is stored nowhere: it is worked out from the times of
// the solves and of the ledger. They are played again in order, through one
// tally, and a badge was earned when its count reached its goal. Only a streak
// cannot be added up like that: as it only grows, its moment is searched for.

type TimedState = PlayerState & {
  solves: Readonly<Record<string, { at: number }>>;
};

export type DatedBadge = {
  badge: Badge;
  /** Undefined: not known, for favorites and shares have no time. */
  at?: number;
};

/**
 * `earned` (badges the player has), the latest first, the undated ones last.
 * `limit` cuts that list.
 */
export function byLatest(
  state: TimedState,
  earned: readonly Badge[],
  limit = Number.POSITIVE_INFINITY,
): DatedBadge[] {
  const { tally, solve, play, pay } = tallyOf(state);
  const undated = earned.filter((b) => b.count(tally) >= b.goal);
  const timed = earned.filter((b) => !undated.includes(b));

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
  const events = [
    ...daySolves.map(({ day, id, at }) => ({ at, feed: () => play(day, id) })),
    ...state.ledger.map((row) => ({ at: row.at, feed: () => pay(row) })),
    ...Object.entries(state.solves).map(([id, first]) => ({
      at: first.at,
      feed: () => solve(id, first),
    })),
  ].sort((a, b) => a.at - b.at);

  const times: number[] = [];
  const reached = new Map<Badge, number>();
  let waiting = timed.filter((b) => b.group !== "streak");
  for (const [i, { at, feed }] of events.entries()) {
    feed();
    if (events[i + 1]?.at === at) continue;
    times.push(at);
    waiting = waiting.filter((b) => {
      if (b.count(tally) < b.goal) return true;
      reached.set(b, at);
      return false;
    });
  }

  const streaks = new Map<number, number>();
  /** The best streak after the first `n` of the times. */
  const streakAfter = (n: number): number => {
    const now = times[n - 1];
    const best =
      streaks.get(n) ??
      streakOf(
        new Set(daySolves.flatMap(({ day, at }) => (at <= now ? day : []))),
        freezeDays(state.ledger.filter((e) => e.at <= now)),
        utcDay(now),
      ).best;
    streaks.set(n, best);
    return best;
  };
  for (const badge of timed) {
    if (badge.group !== "streak" || times.length === 0) continue;
    let from = 0;
    let to = times.length;
    while (to - from > 1) {
      const middle = (from + to) >> 1;
      if (streakAfter(middle) >= badge.goal) to = middle;
      else from = middle;
    }
    reached.set(badge, times[to - 1]);
  }

  const dated = timed
    // A goal that is never reached here goes with the last time.
    .map((badge) => ({ badge, at: reached.get(badge) ?? times.at(-1) }))
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return [...dated, ...undated.map((badge) => ({ badge }))].slice(0, limit);
}
