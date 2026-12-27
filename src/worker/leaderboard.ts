import { utcDay, weekStart } from "../core/day.ts";
import { BOARD_TESTS, boardFrom, SCALE } from "../core/iq.ts";
import { levelType } from "../core/registry.ts";
import { json, NO_STORE, notFound } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import type { Call } from "./play.ts";

// Leaderboards: rank, nickname, avatar and value, never an id. Anonymous
// players (`hidden`) keep their rank, with an empty nickname and avatar: nothing
// tells who they are, nor two of them apart. Equal stars, IQ scores or numbers of
// doors go to who got there first. The boards of stars are also there for one
// puzzle type (`?type=`): the stars of its levels only, so not those of a streak
// or of the daily three. The boards of the day's puzzle, of the IQ test and of the
// doors are not.

const PAGE_SIZE = 50; // the same in src/client/boards/Board.tsx
const CACHE_SECONDS = 30;

type Row = {
  rank: number;
  nickname: string;
  avatar: string;
  value: number;
  total: number;
};

/**
 * Each board's `player_id, value, reached`; ?1 is its first day (for `iq` the
 * Monday of its first week). `typed`: it can be of one type, whose level ids are
 * then ?3.
 */
type Board = {
  sql(only: string): string;
  order: "ASC" | "DESC";
  typed: boolean;
  from(today: string): string;
};

const BOARDS: Record<string, Board> = {
  "stars-week": {
    sql: (only) => `SELECT player_id, sum(amount) AS value, max(at) AS reached
      FROM ledger WHERE kind = 'earn' AND imported = 0 AND day >= ?1 ${only}
      GROUP BY player_id`,
    order: "DESC",
    typed: true,
    from: weekStart,
  },
  "stars-all": {
    sql: (only) => `SELECT player_id, sum(amount) AS value, max(at) AS reached
      FROM ledger WHERE kind = 'earn' AND day >= ?1 ${only}
      GROUP BY player_id`,
    order: "DESC",
    typed: true,
    from: () => "",
  },
  // Milliseconds on today's Puzzle of the Day.
  daily: {
    sql: () => `SELECT player_id, duration_ms AS value, 0 AS reached
      FROM daily_times WHERE day = ?1`,
    order: "ASC",
    typed: false,
    from: (today) => today,
  },
  // `averageOf` of src/core/iq.ts in SQL: the mean theta of the last tests, and
  // only then `scoreOf`. round() and Math.round agree on all that is above 0.
  iq: {
    sql: () => `SELECT player_id, min(100, max(0, round(
        100 * (avg(theta) - (${SCALE.zero})) / (${SCALE.full} - (${SCALE.zero}))
      ))) AS value, max(finished_at) AS reached
      FROM (SELECT player_id, theta, finished_at, row_number() OVER
          (PARTITION BY player_id ORDER BY finished_at DESC, created_at DESC)
          AS nth
        FROM iq_tests WHERE finished_at IS NOT NULL AND week >= ?1)
      WHERE nth <= ${BOARD_TESTS} GROUP BY player_id`,
    order: "DESC",
    typed: false,
    from: boardFrom,
  },
  // Opened doors. The GLOB stays as in the index `solves_doors`, or it is not
  // used. There is no first day, but every board binds ?1.
  doors: {
    sql: () => `SELECT player_id, count(*) AS value, max(solved_at) AS reached
      FROM solves WHERE level_id GLOB 'door-*' AND ?1 = ''
      GROUP BY player_id`,
    order: "DESC",
    typed: false,
    from: () => "",
  },
};

/** The `?type=` of a request; null for the board of every type. */
const typeOf = (request: Request) =>
  new URL(request.url).searchParams.get("type");

/** Null for a board that is not there. */
function boardOf(name: string, type: string | null): Board | null {
  const board = Object.hasOwn(BOARDS, name) ? BOARDS[name] : undefined;
  if (!board) return null;
  return type === null || (board.typed && levelType(type)) ? board : null;
}

const idsOf = async (env: Env, type: string) =>
  (await catalogue(env)).ofType(type).map((l) => l.id);

/** `ids`: the levels that count; null for all of them. */
function ranked(
  env: Env,
  board: Board,
  ids: readonly string[] | null,
  where: string,
  value: string | number,
) {
  const only =
    ids === null ? "" : "AND level_id IN (SELECT value FROM json_each(?3))";
  return env.DB.prepare(
    `SELECT rank, nickname, avatar, value, total FROM (
       SELECT b.player_id, iif(p.hidden, '', p.nickname) AS nickname,
         iif(p.hidden, '', p.avatar) AS avatar, b.value, row_number() OVER
         (ORDER BY b.value ${board.order}, b.reached, b.player_id) AS rank,
         count(*) OVER () AS total
       FROM (${board.sql(only)}) b JOIN players p ON p.id = b.player_id
     ) WHERE ${where} ORDER BY rank`,
  ).bind(
    board.from(utcDay(Date.now())),
    value,
    ...(ids === null ? [] : [JSON.stringify(ids)]),
  );
}

/**
 * One answer per path and `query` for everyone, kept for 30 s in each colo.
 * `query` is only what was checked, never as it came: it could bust the cache.
 */
export async function shared(
  request: Request,
  compute: () => Promise<unknown>,
  query: Record<string, string> = {},
): Promise<Response> {
  const { origin, pathname } = new URL(request.url);
  const key = new Request(`${origin}${pathname}?${new URLSearchParams(query)}`);
  const hit = await caches.default.match(key);
  if (hit) return new Response(hit.body, hit);
  const res = json(await compute(), 200, {
    "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
  });
  await caches.default.put(key, res.clone());
  return res;
}

/**
 * `GET /api/boards/:board?type=&page=` → `{ entries, total }`, 50 a page. Past
 * the last page it is the last one; not a page number, the first.
 */
export async function board(
  request: Request,
  env: Env,
  name: string,
): Promise<Response> {
  const asked = new URL(request.url).searchParams.get("page") ?? "";
  const page = /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) : 1;
  const type = typeOf(request);
  const known = boardOf(name, type);
  if (!known) return notFound();
  return shared(
    request,
    async () => {
      const { results } = await ranked(
        env,
        known,
        type === null ? null : await idsOf(env, type),
        `(rank - 1) / ${PAGE_SIZE} = min(?2, (total - 1) / ${PAGE_SIZE})`,
        page - 1,
      ).all<Row>();
      return {
        entries: results.map(({ total: _, ...entry }) => entry),
        total: results[0]?.total ?? 0,
      };
    },
    { page: String(page), ...(type === null ? {} : { type }) },
  );
}

/** `GET /api/boards/:board/me?type=` → `{ rank, value }`, null when not on it. */
export async function myRank({
  request,
  env,
  player,
  id,
}: Call): Promise<Response> {
  const type = typeOf(request);
  const known = boardOf(id, type);
  if (!known) return notFound();
  const ids = type === null ? null : await idsOf(env, type);
  const row = await ranked(env, known, ids, "player_id = ?2", player.id).first<{
    rank: number;
    value: number;
  }>();
  const { rank = null, value = null } = row ?? {};
  return json({ rank, value }, 200, NO_STORE);
}

const MOST = 5;

/** Who has played what: a solve removes its attempt, a replay adds one again. */
const PLAYED = `SELECT player_id, level_id FROM solves
  UNION SELECT player_id, level_id FROM attempts`;

/**
 * `GET /api/type-stats?type=` → `{ played, failed }`, each `{ id, players }[]`:
 * the levels of a type that the most accounts have started or solved, and have
 * lost. An account counts once per level.
 */
export async function typeStats(request: Request, env: Env): Promise<Response> {
  const type = typeOf(request);
  if (type === null || !levelType(type)) return notFound();
  return shared(
    request,
    async () => {
      const ids = JSON.stringify(await idsOf(env, type));
      const most = (rows: string) =>
        env.DB.prepare(
          `SELECT level_id AS id, count(*) AS players FROM (${rows})
           WHERE level_id IN (SELECT value FROM json_each(?))
           GROUP BY level_id ORDER BY players DESC, level_id LIMIT ${MOST}`,
        ).bind(ids);
      const [played, failed] = await env.DB.batch([
        most(PLAYED),
        most("SELECT player_id, level_id FROM fails"),
      ]);
      return { played: played?.results, failed: failed?.results };
    },
    { type },
  );
}

/** `GET /api/stats` → `{ players }`: how many there are, anonymous ones too. */
export const stats = (request: Request, env: Env): Promise<Response> =>
  shared(request, () =>
    env.DB.prepare("SELECT count(*) AS players FROM players").first(),
  );
