import { utcDay, weekStart } from "../core/day.ts";
import { json, NO_STORE, notFound } from "./api.ts";
import type { Call } from "./play.ts";

// Leaderboards: rank, nickname and value, never an id. Hidden players are on
// none of them. Equal stars go to who got there first.

const TOP = 100;
const CACHE_SECONDS = 30;

/** Each board's `player_id, value, reached`; ?1 is its first day. */
const BOARDS: Record<
  string,
  { sql: string; order: "ASC" | "DESC"; from(today: string): string }
> = {
  "stars-week": {
    sql: `SELECT player_id, sum(amount) AS value, max(at) AS reached
      FROM ledger WHERE kind = 'earn' AND imported = 0 AND day >= ?1
      GROUP BY player_id`,
    order: "DESC",
    from: weekStart,
  },
  "stars-all": {
    sql: `SELECT player_id, sum(amount) AS value, max(at) AS reached
      FROM ledger WHERE kind = 'earn' AND day >= ?1 GROUP BY player_id`,
    order: "DESC",
    from: () => "",
  },
  // Milliseconds on today's Puzzle of the Day.
  daily: {
    sql: `SELECT player_id, duration_ms AS value, 0 AS reached
      FROM daily_times WHERE day = ?1`,
    order: "ASC",
    from: (today) => today,
  },
};

function ranked(env: Env, name: string, where: string, value: string | number) {
  const board = Object.hasOwn(BOARDS, name) ? BOARDS[name] : undefined;
  if (!board) return null;
  return env.DB.prepare(
    `SELECT rank, nickname, value FROM (
       SELECT b.player_id, p.nickname, b.value, row_number() OVER
         (ORDER BY b.value ${board.order}, b.reached, b.player_id) AS rank
       FROM (${board.sql}) b JOIN players p ON p.id = b.player_id
       WHERE p.hidden = 0
     ) WHERE ${where} ORDER BY rank`,
  ).bind(board.from(utcDay(Date.now())), value);
}

/** The same answer for everyone, kept for 30 s: D1 is asked once per colo. */
async function shared(
  request: Request,
  compute: () => Promise<unknown>,
): Promise<Response> {
  const { origin, pathname } = new URL(request.url);
  const key = new Request(`${origin}${pathname}`); // no query: it could bust it
  const hit = await caches.default.match(key);
  if (hit) return new Response(hit.body, hit);
  const res = json(await compute(), 200, {
    "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
  });
  await caches.default.put(key, res.clone());
  return res;
}

/** `GET /api/boards/:board` → `{ entries }`, the top 100. */
export async function board(
  request: Request,
  env: Env,
  name: string,
): Promise<Response> {
  const query = ranked(env, name, "rank <= ?2", TOP);
  if (!query) return notFound();
  return shared(request, async () => ({
    entries: (await query.all()).results,
  }));
}

/** `GET /api/boards/:board/me` → `{ rank, value }`, null when not on it. */
export async function myRank({ env, player, id }: Call): Promise<Response> {
  const query = ranked(env, id, "player_id = ?2", player.id);
  if (!query) return notFound();
  const row = await query.first<{ rank: number; value: number }>();
  const { rank = null, value = null } = row ?? {};
  return json({ rank, value }, 200, NO_STORE);
}

/** `GET /api/stats` → `{ players }`: how many are not hidden. */
export const stats = (request: Request, env: Env): Promise<Response> =>
  shared(request, () =>
    env.DB.prepare(
      "SELECT count(*) AS players FROM players WHERE hidden = 0",
    ).first(),
  );
