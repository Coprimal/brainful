import { utcDay } from "../core/day.ts";
import { doorsOpened } from "../core/doors.ts";
import { earnedBadges } from "../core/economy/badges.ts";
import { freezeDays, streakOf } from "../core/economy/streak.ts";
import type { Difficulty } from "../core/level.ts";
import { registry } from "../core/registry.ts";
import { json, NO_STORE, notFound } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { readGame } from "./economy.ts";
import { shared } from "./leaderboard.ts";

// A player's public page. Their published levels are a list of their own:
// `GET /api/community?player=`.

type Stats = {
  /** All stars ever earned, as on the board of all time; never the balance. */
  stars: number;
  streak: { current: number; best: number };
  /** Official levels. */
  solved: Record<Difficulty, number> & { types: Record<string, number> };
  /** Opened doors. */
  doors: number;
  /** Ids of src/core/economy/badges.ts. */
  badges: string[];
};

async function statsOf(env: Env, id: string): Promise<Stats> {
  const [game, published, rest] = await Promise.all([
    readGame(env, id),
    catalogue(env),
    env.DB.batch([
      env.DB.prepare(
        "SELECT level_id, duration_ms, hinted FROM solves WHERE player_id = ?",
      ).bind(id),
      env.DB.prepare("SELECT level_id FROM favorites WHERE player_id = ?").bind(
        id,
      ),
      env.DB.prepare("SELECT shares FROM players WHERE id = ?").bind(id),
    ]),
  ]);
  const [solves, hearts, me] = rest.map((r) => r.results) as [
    { level_id: string; duration_ms: number; hinted: number }[],
    { level_id: string }[],
    { shares: number }[],
  ];
  const { ledger, daySolves } = game;
  const today = utcDay(Date.now());
  const solved: Stats["solved"] = {
    easy: 0,
    medium: 0,
    hard: 0,
    superhard: 0,
    types: {},
  };
  for (const { level_id } of solves) {
    const level = published.byId.get(level_id);
    if (!level) continue;
    solved[level.difficulty]++;
    solved.types[level.type] = (solved.types[level.type] ?? 0) + 1;
  }
  const byId = Object.fromEntries(
    solves.map((s) => [
      s.level_id,
      { ms: s.duration_ms, hinted: s.hinted === 1 },
    ]),
  );
  const { current, best } = streakOf(
    Object.keys(daySolves),
    freezeDays(ledger),
    today,
  );
  return {
    stars: ledger.reduce((n, e) => n + (e.kind === "earn" ? e.amount : 0), 0),
    streak: { current, best },
    solved,
    doors: doorsOpened(byId),
    badges: earnedBadges(
      {
        solves: byId,
        daySolves,
        ledger,
        hearts: hearts.map((h) => h.level_id),
        shares: me[0]?.shares ?? 0,
        levels: published.all,
        today,
      },
      Object.keys(registry),
    ),
  };
}

/**
 * `GET /api/players/:id` → `{ nickname, stats }`. A part missing from `stats`
 * is one the player does not show: all of them when they are anonymous on the
 * leaderboards. Their published levels name them all the same, so an anonymous
 * player without one has no page.
 */
export async function playerPage(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  // Asked each time, before any cache: going anonymous works at once.
  const player = await env.DB.prepare(
    `SELECT nickname, hidden, EXISTS (SELECT 1 FROM creations
       WHERE player_id = ?1 AND status = 'published') AS author
     FROM players WHERE id = ?1`,
  )
    .bind(id)
    .first<{ nickname: string; hidden: number; author: number }>();
  if (!player || (player.hidden && !player.author)) return notFound();
  const { nickname, hidden } = player;
  if (hidden) return json({ nickname, stats: {} }, 200, NO_STORE);
  const kept = await shared(request, async () => ({
    nickname,
    stats: await statsOf(env, id),
  }));
  // Kept here only: the browser would go on showing it.
  const res = new Response(kept.body, kept);
  res.headers.set("Cache-Control", NO_STORE["Cache-Control"]);
  return res;
}
