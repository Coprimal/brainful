import { z } from "zod";
import { isCreationId, REPORT_REASONS } from "../core/creation.ts";
import { utcDay } from "../core/day.ts";
import { Difficulty, type Level, type LevelFile } from "../core/level.ts";
import { levelType } from "../core/registry.ts";
import {
  badRequest,
  GuideMs,
  json,
  NO_STORE,
  notFound,
  parseBody,
} from "./api.ts";
import { Flat } from "./creations.ts";
import { ownsType } from "./economy.ts";
import { shared } from "./leaderboard.ts";
import type { Call } from "./play.ts";
import { sessionPlayer } from "./session.ts";

// Published levels of players, for everybody. Columns are always named: the
// author's `solution` and `doc` are never in an answer. Nothing here pays
// stars, so this file never imports economy.ts nor writes to the tables of the
// game. An author anonymous on the leaderboards is still named; the author of a
// level whose account is gone has an empty name and id.

const PAGE_SIZE = 24;

// The id last: the order stays the same from page to page.
const ORDER = {
  new: "c.published_at DESC, c.id",
  played: "count(s.player_id) DESC, c.published_at DESC, c.id",
};

type Entry = {
  id: string;
  type: string;
  title: string;
  difficulty: Difficulty;
  author: string;
  publishedAt: number;
  plays: number;
  solves: number;
};

/**
 * `GET /api/community?type=&difficulty=&player=&sort=new|played&page=` →
 * `{ entries, total }`, 24 a page. Pages are as on the leaderboards.
 * `difficulty`: one or more, with commas between. `player`: one author's;
 * somebody without a level looks like nobody.
 */
export async function listCommunity(
  request: Request,
  env: Env,
): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const wanted = searchParams.get("difficulty")?.split(",");
  if (type !== null && !levelType(type)?.creatable) return notFound();
  if (wanted?.some((d) => !Difficulty.safeParse(d).success)) return notFound();
  // In one order and each once, so the same ones share an answer.
  const some = Difficulty.options.filter((d) => wanted?.includes(d) ?? true);
  const difficulties = some.length < Difficulty.options.length ? some : null;
  const by = searchParams.get("player");
  if (by !== null && !z.uuid().safeParse(by).success) {
    return json({ entries: [], total: 0 }, 200, NO_STORE);
  }
  const sort = searchParams.get("sort") === "played" ? "played" : "new";
  const asked = searchParams.get("page") ?? "";
  const page = /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) : 1;
  return shared(
    request,
    async () => {
      const { results } = await env.DB.prepare(
        `SELECT id, type, title, difficulty, author, publishedAt, plays, solves,
           total
         FROM (
           SELECT c.id, c.type, c.title, c.difficulty,
             coalesce(p.nickname, '') AS author,
             c.published_at AS publishedAt, count(s.player_id) AS plays,
             count(s.solved_at) AS solves, count(*) OVER () AS total,
             row_number() OVER (ORDER BY ${ORDER[sort]}) AS n
           FROM creations c LEFT JOIN players p ON p.id = c.player_id
             LEFT JOIN creation_plays s ON s.creation_id = c.id
           WHERE c.status = 'published'
             ${type === null ? "" : "AND c.type = ?1"}
             ${difficulties === null ? "" : "AND c.difficulty IN (SELECT value FROM json_each(?2))"}
             ${by === null ? "" : "AND c.player_id = ?3"}
           GROUP BY c.id
         ) WHERE (n - 1) / ${PAGE_SIZE} = min(?4, (total - 1) / ${PAGE_SIZE})
         ORDER BY n`,
      )
        .bind(type, difficulties && JSON.stringify(difficulties), by, page - 1)
        .all<Entry & { total: number }>();
      return {
        entries: results.map(({ total: _, ...entry }) => entry),
        total: results[0]?.total ?? 0,
      };
    },
    {
      ...(type === null ? {} : { type }),
      ...(difficulties === null ? {} : { difficulty: difficulties.join() }),
      ...(by === null ? {} : { player: by }),
      sort,
      page: String(page),
    },
  );
}

/**
 * `GET /api/community/:id` → `{ level, title, author, authorId, plays, solves,
 * mine, past }`. `authorId` is the address of their page. `past` is the signed-in player's first solve, `{ at, ms, submission }`
 * or null; its `ms` is null when the start was not stored.
 */
export async function getCommunity(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  if (!isCreationId(id)) return notFound();
  const player = await sessionPlayer(request, env);
  // For a guest ?2 is null, which equals no player.
  const row = await env.DB.prepare(
    `SELECT c.type, c.title, c.difficulty, c.data,
       coalesce(p.nickname, '') AS author, coalesce(p.id, '') AS authorId,
       c.player_id = ?2 AS mine,
       (SELECT count(*) FROM creation_plays WHERE creation_id = c.id) AS plays,
       (SELECT count(solved_at) FROM creation_plays WHERE creation_id = c.id)
         AS solves,
       own.solved_at AS at, own.duration_ms AS ms, own.submission
     FROM creations c LEFT JOIN players p ON p.id = c.player_id
       LEFT JOIN creation_plays own
         ON own.creation_id = c.id AND own.player_id = ?2
     WHERE c.id = ?1 AND c.status = 'published'`,
  )
    .bind(id, player?.id ?? null)
    .first<
      Omit<Entry, "id" | "publishedAt"> & {
        authorId: string;
        data: string;
        mine: number | null;
        at: number | null;
        ms: number | null;
        submission: string;
      }
    >();
  if (!row) return notFound();
  const { type, title, difficulty, author, authorId, at, ms } = row;
  const { plays, solves } = row;
  const level: LevelFile = {
    id,
    type,
    difficulty,
    credit: { name: author || "?" }, // no name may be empty
    data: JSON.parse(row.data),
  };
  const mine = row.mine === 1;
  const past =
    at === null ? null : { at, ms, submission: JSON.parse(row.submission) };
  return json(
    { level, title, author, authorId, plays, solves, mine, past },
    200,
    NO_STORE,
  );
}

// The three writes of a signed-in player. Their conditions are part of the
// statement, so two requests cannot both pass and a level taken down meanwhile
// gets nothing. A write that changed nothing does not say why, so the answer
// comes from a look at the level in the same batch.

/** What ?1 names, when ?2 may play it: published, and not their own. */
const PLAYABLE = `FROM creations
  WHERE id = ?1 AND status = 'published' AND player_id <> ?2`;

const findPublished = ({ env, player, id }: Call) =>
  env.DB.prepare(
    `SELECT player_id = ?2 AS mine FROM creations
     WHERE id = ?1 AND status = 'published'`,
  ).bind(id, player.id);

/**
 * `POST /api/community/:id/start` → `{ ok: true }`: a fresh clock, until the
 * player has solved it. The author has none. A level of a puzzle type that the
 * player has not bought is 404.
 */
export async function startCommunity(call: Call) {
  const { env, player, id } = call;
  if (!isCreationId(id)) return notFound();
  const made = await env.DB.prepare("SELECT type FROM creations WHERE id = ?")
    .bind(id)
    .first<{ type: string }>();
  if (!made || !(await ownsType(env, player.id, made.type))) return notFound();
  const [, level] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO creation_plays (creation_id, player_id, started_at)
       SELECT ?1, ?2, ?3 ${PLAYABLE}
       ON CONFLICT DO UPDATE SET started_at = excluded.started_at
       WHERE solved_at IS NULL`,
    ).bind(id, player.id, Date.now()),
    findPublished(call),
  ]);
  return level?.results.length ? json({ ok: true }) : notFound();
}

const Solve = z.object({ submission: Flat, guideMs: GuideMs });

/**
 * `POST /api/community/:id/solve` `{ submission, guideMs? }` → `{ ok: true, ms }` or
 * `{ ok: false, reason }`. Only the first solve is kept, and `ms` is always its
 * time: null without a stored start, and for the author, whose own is not kept.
 */
export async function solveCommunity({ request, env, player, id }: Call) {
  if (!isCreationId(id)) return notFound();
  const body = await parseBody(request, Solve);
  if (!body) return badRequest();
  const row = await env.DB.prepare(
    `SELECT type, difficulty, data FROM creations
     WHERE id = ? AND status = 'published'`,
  )
    .bind(id)
    .first<{ type: string; difficulty: Difficulty; data: string }>();
  if (!row || !(await ownsType(env, player.id, row.type))) return notFound();
  const now = Date.now();
  const level: Level = {
    id,
    type: row.type,
    difficulty: row.difficulty,
    no: 1,
    credit: { name: "" },
    added: utcDay(now),
    data: JSON.parse(row.data),
  };
  const { submission, guideMs } = body;
  if (!levelType(row.type)?.verify(level, submission).ok) {
    return json({ ok: false, reason: "wrong" });
  }
  const [, kept] = await env.DB.batch<{ ms: number | null }>([
    env.DB.prepare(
      `INSERT INTO creation_plays
       (creation_id, player_id, solved_at, submission)
       SELECT ?1, ?2, ?3, ?4 ${PLAYABLE}
       ON CONFLICT DO UPDATE SET solved_at = excluded.solved_at,
         duration_ms = max(0, excluded.solved_at - started_at - ?5),
         submission = excluded.submission
       WHERE solved_at IS NULL`,
    ).bind(id, player.id, now, JSON.stringify(submission), guideMs),
    env.DB.prepare(
      `SELECT s.duration_ms AS ms FROM creations c
         LEFT JOIN creation_plays s
           ON s.creation_id = c.id AND s.player_id = ?2
       WHERE c.id = ?1 AND c.status = 'published'`,
    ).bind(id, player.id),
  ]);
  const solve = kept?.results[0];
  return solve ? json({ ok: true, ms: solve.ms }) : notFound();
}

const Report = z.object({ reason: z.enum(REPORT_REASONS) });

/**
 * `POST /api/community/:id/report` `{ reason }` → `{ ok: true }`. One per player
 * and level: an open one stays as it is, a resolved one is replaced.
 */
export async function reportCommunity(call: Call) {
  const { request, env, player, id } = call;
  if (!isCreationId(id)) return notFound();
  const body = await parseBody(request, Report);
  if (!body) return badRequest();
  const [, level] = await env.DB.batch<{ mine: number }>([
    env.DB.prepare(
      `INSERT INTO creation_reports (creation_id, player_id, reason, at)
       SELECT ?1, ?2, ?3, ?4 ${PLAYABLE}
       ON CONFLICT DO UPDATE SET reason = excluded.reason, at = excluded.at,
         resolved_at = NULL
       WHERE resolved_at IS NOT NULL`,
    ).bind(id, player.id, body.reason, Date.now()),
    findPublished(call),
  ]);
  const found = level?.results[0];
  if (!found) return notFound();
  return found.mine ? json({ error: "own-level" }, 409) : json({ ok: true });
}
