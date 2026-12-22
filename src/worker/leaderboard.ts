import { utcDay, weekStart } from "../core/day.ts";
import { json, NO_STORE, notFound } from "./api.ts";
import type { Call } from "./play.ts";

// Leaderboards: rank, nickname and value, never an id. Hidden players are on
// none of them. Equal stars go to who got there first.

const PAGE_SIZE = 50; // the same in src/client/boards/Board.tsx
const CACHE_SECONDS = 30;

type Row = { rank: number; nickname: string; value: number; total: number };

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
    `SELECT rank, nickname, value, total FROM (
       SELECT b.player_id, p.nickname, b.value, row_number() OVER
         (ORDER BY b.value ${board.order}, b.reached, b.player_id) AS rank,
         count(*) OVER () AS total
       FROM (${board.sql}) b JOIN players p ON p.id = b.player_id
       WHERE p.hidden = 0
     ) WHERE ${where} ORDER BY rank`,
  ).bind(board.from(utcDay(Date.now())), value);
}

/** One answer per path and page for everyone, kept for 30 s in each colo. */
async function shared(
  request: Request,
  compute: () => Promise<unknown>,
  page = 1,
): Promise<Response> {
  const { origin, pathname } = new URL(request.url);
  // Never the query as it came: it could bust the cache.
  const query = page > 1 ? `?page=${page}` : "";
  const key = new Request(`${origin}${pathname}${query}`);
  const hit = await caches.default.match(key);
  if (hit) return new Response(hit.body, hit);
  const res = json(await compute(), 200, {
    "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
  });
  await caches.default.put(key, res.clone());
  return res;
}

/**
 * `GET /api/boards/:board?page=` → `{ entries, total }`, 50 a page. Past the
 * last page it is the last one; not a page number, the first.
 */
export async function board(
  request: Request,
  env: Env,
  name: string,
): Promise<Response> {
  const asked = new URL(request.url).searchParams.get("page") ?? "";
  const page = /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) : 1;
  const query = ranked(
    env,
    name,
    `(rank - 1) / ${PAGE_SIZE} = min(?2, (total - 1) / ${PAGE_SIZE})`,
    page - 1,
  );
  if (!query) return notFound();
  return shared(
    request,
    async () => {
      const { results } = await query.all<Row>();
      return {
        entries: results.map(({ total: _, ...entry }) => entry),
        total: results[0]?.total ?? 0,
      };
    },
    page,
  );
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
