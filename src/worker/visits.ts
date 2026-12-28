import { z } from "zod";
import { addDays, utcDay } from "../core/day.ts";
import { levelType } from "../core/registry.ts";
import { mismatch } from "../core/vote.ts";
import { isAdmin } from "./admin.ts";
import { badRequest, json, NO_STORE, parseBody } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { LOW_RESERVE } from "./release.ts";

// Visit statistics: what the browser reports is added to totals of the UTC
// day. No cookie and no ID; the IP address and the User-Agent are never
// stored. Anyone can post here, so the totals are only as true as the reports.

/**
 * Rows the statistics may write a day. D1 Free stops every write of the site
 * at 100,000 rows a day, so the rest is left to the game.
 */
const MAX_WRITES = 40_000;
const MAX_DOMAINS = 50; // new referrers a day
const MAX_SECONDS = 1800; // a report
/**
 * Reports a level takes a day, from all browsers together. It bounds how far a
 * flood moves a level's difficulty in a day, but one browser can still send
 * them all. A report past the cap loses its start and its solve alike; only a
 * play sent in two reports can lose its solve alone.
 */
const DAY_CAP = 40;
const KEEP_DAYS = 396; // 13 months
const SHOWN_DAYS = 30;
const SHOWN_LEVELS = 50;

const BOT = /(?<!cu)bot|crawl|spider|headless|preview/i; // Cubot makes phones

// The first that fits: most browsers also name Chrome or Safari.
const BROWSERS: [string, RegExp][] = [
  ["edge", /Edg(e|A|iOS)?\//],
  ["opera", /OPR\/|OPiOS\/|OPT\/|Opera/],
  ["samsung", /SamsungBrowser\//],
  ["firefox", /Firefox\/|FxiOS\//],
  ["chrome", /Chrome\/|CriOS\//],
  ["safari", /Safari\//],
];

const browserOf = (agent: string): string =>
  BROWSERS.find(([, pattern]) => pattern.test(agent))?.[0] ?? "other";

function deviceOf(agent: string): string {
  const mobile = agent.includes("Mobi");
  // An iPad may say "Mobile" too; an Android tablet does not.
  if (agent.includes("iPad") || (agent.includes("Android") && !mobile)) {
    return "tablet";
  }
  return mobile ? "phone" : "computer";
}

/** A public domain name, "direct" without a referrer, or "other". */
function referrerOf(host: string): string {
  if (host === "") return "direct";
  const domain = host.toLowerCase().replace(/^www\./, "");
  return domain.length <= 100 &&
    /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(domain) &&
    !/\.(local|internal|lan|home|corp)$/.test(domain)
    ? domain
    : "other";
}

function countryOf(request: Request): string {
  const country = String(request.cf?.country);
  // XX: Cloudflare does not know it.
  return /^(?!XX)[A-Z]{2}$/.test(country) ? country : "other";
}

/** Reports of the admin and of bots are answered, but not counted. */
export const counted = async (request: Request, env: Env) =>
  !BOT.test(request.headers.get("User-Agent") ?? "") &&
  !(await isAdmin(request, env));

/** First in each batch: `rows` more written today, unless none are left. */
export const spend = (env: Env, day: string, rows: number) =>
  env.DB.prepare(
    `INSERT INTO visit_counts VALUES (?1, 'writes', '', ?2)
     ON CONFLICT DO UPDATE SET n = n + excluded.n WHERE n < ${MAX_WRITES}`,
  ).bind(day, rows);

/** Whether the budget of day ?1 still has rows. */
export const LEFT = `(SELECT n FROM visit_counts
  WHERE day = ?1 AND name = 'writes' AND value = '') < ${MAX_WRITES}`;

const Visit = z.object({ referrer: z.string(), signedIn: z.boolean() });

/** `POST /api/visits` `{ referrer, signedIn }` → `{ ok: true }` */
export async function countVisit(
  request: Request,
  env: Env,
): Promise<Response> {
  const body = await parseBody(request, Visit);
  if (!body) return badRequest();
  if (!(await counted(request, env))) return json({ ok: true });

  const day = utcDay(Date.now());
  const agent = request.headers.get("User-Agent") ?? "";
  const add = (name: string, value: string) =>
    env.DB.prepare(
      `INSERT INTO visit_counts SELECT ?1, ?2, ?3, 1 WHERE ${LEFT}
       ON CONFLICT DO UPDATE SET n = n + 1`,
    ).bind(day, name, value);
  const old = addDays(day, -KEEP_DAYS);
  await env.DB.batch([
    spend(env, day, 6),
    // A new domain after the day's first ones counts as "other".
    env.DB.prepare(
      `INSERT INTO visit_counts SELECT ?1, 'referrer', CASE
         WHEN ?2 IN ('direct', 'other') OR EXISTS
           (SELECT 1 FROM visit_counts
            WHERE day = ?1 AND name = 'referrer' AND value = ?2)
         OR (SELECT count(*) FROM visit_counts
             WHERE day = ?1 AND name = 'referrer'
               AND value NOT IN ('direct', 'other')) < ${MAX_DOMAINS}
         THEN ?2 ELSE 'other' END, 1 WHERE ${LEFT}
       ON CONFLICT DO UPDATE SET n = n + 1`,
    ).bind(day, referrerOf(body.referrer)),
    add("browser", browserOf(agent)),
    add("device", deviceOf(agent)),
    add("country", countryOf(request)),
    add("player", body.signedIn ? "member" : "guest"),
    env.DB.prepare("DELETE FROM visit_counts WHERE day < ?").bind(old),
    env.DB.prepare("DELETE FROM play_counts WHERE day < ?").bind(old),
  ]);
  return json({ ok: true });
}

const Play = z.object({
  type: z.string().refine((type) => levelType(type) !== undefined),
  seconds: z.int().min(0),
  started: z.boolean(),
  solved: z.boolean(),
  /** Only while the player has not solved the level before. */
  levelId: z.string().optional(),
});

/**
 * `POST /api/plays` `{ type, seconds, started, solved, levelId? }` →
 * `{ ok: true }`. An official level's starts and solves are added up too, up
 * to `DAY_CAP` reports a day.
 */
export async function countPlay(request: Request, env: Env): Promise<Response> {
  const body = await parseBody(request, Play);
  if (!body) return badRequest();
  if (!(await counted(request, env))) return json({ ok: true });

  const day = utcDay(Date.now());
  const level = body.levelId
    ? (await catalogue(env)).byId.get(body.levelId)
    : undefined;
  const forLevel =
    level?.type === body.type && (body.started || body.solved)
      ? [
          env.DB.prepare(
            `INSERT INTO level_counts
               (level_id, difficulty, starts, solves, day, day_n)
             SELECT ?2, ?3, ?4, ?5, ?1, 1 WHERE ${LEFT}
             ON CONFLICT DO UPDATE SET starts = starts + excluded.starts,
               solves = solves + excluded.solves,
               day_n = iif(day = excluded.day, day_n, 0) + 1,
               day = excluded.day
             WHERE day <> excluded.day OR day_n < ${DAY_CAP}`,
          ).bind(
            day,
            level.id,
            level.difficulty,
            Number(body.started),
            Number(body.solved),
          ),
        ]
      : [];
  await env.DB.batch([
    spend(env, day, 2 + forLevel.length),
    ...forLevel,
    env.DB.prepare(
      `INSERT INTO play_counts SELECT ?1, ?2, ?3, ?4, ?5 WHERE ${LEFT}
       ON CONFLICT DO UPDATE SET starts = starts + excluded.starts,
         solves = solves + excluded.solves,
         seconds = seconds + excluded.seconds`,
    ).bind(
      day,
      body.type,
      Number(body.started),
      Number(body.solved),
      Math.min(body.seconds, MAX_SECONDS),
    ),
  ]);
  return json({ ok: true });
}

type LevelRow = {
  id: string;
  difficulty: string;
  starts: number;
  solves: number;
  tooEasy: number;
  aboutRight: number;
  tooHard: number;
  /** Votes of the Feedback button. */
  saidEasy: number;
  saidHard: number;
};

/** What players say about the levels, the ones to look at first. */
async function levelRows(env: Env, rows: LevelRow[]) {
  const { byId } = await catalogue(env);
  const against = (r: LevelRow) =>
    r.tooEasy + r.tooHard + r.saidEasy + r.saidHard;
  return rows
    .flatMap((row) => {
      const level = byId.get(row.id);
      // Said while it had another difficulty: that is settled.
      if (level?.difficulty !== row.difficulty) return [];
      const { type, no } = level;
      const { tooEasy, aboutRight, tooHard } = row;
      const found = mismatch(tooEasy, aboutRight, tooHard);
      return [{ ...row, type, no, mismatch: found }];
    })
    .sort(
      (a, b) =>
        Number(b.mismatch !== null) - Number(a.mismatch !== null) ||
        against(b) - against(a) ||
        b.starts - b.solves - (a.starts - a.solves),
    )
    .slice(0, SHOWN_LEVELS);
}

/**
 * `GET /api/admin/visits` →
 * `{ today, days, counts, plays, full, levels, reserve }`: the totals of the
 * last 30 days. `days`: visits a day; `full`: days out of budget; `levels`:
 * since the first day, at most 50; `reserve`: the types with generated levels
 * that have `LOW_RESERVE` or fewer left to release, now.
 */
export async function listVisits(
  request: Request,
  env: Env,
): Promise<Response> {
  if (!(await isAdmin(request, env))) {
    return json({ error: "forbidden" }, 403, NO_STORE);
  }
  const today = utcDay(Date.now());
  const since = (sql: string) =>
    env.DB.prepare(sql).bind(addDays(today, 1 - SHOWN_DAYS));
  const [days, counts, plays, full, byLevel, reserve] = await env.DB.batch<
    Record<string, unknown>
  >([
    since(
      `SELECT day, sum(n) AS n FROM visit_counts
       WHERE day >= ? AND name = 'player' GROUP BY day ORDER BY day`,
    ),
    since(
      `SELECT name, value, sum(n) AS n FROM visit_counts
       WHERE day >= ? AND name <> 'writes'
       GROUP BY name, value ORDER BY sum(n) DESC, name, value`,
    ),
    since(
      `SELECT type, sum(starts) AS starts, sum(solves) AS solves,
         sum(seconds) AS seconds
       FROM play_counts WHERE day >= ?
       GROUP BY type ORDER BY sum(seconds) DESC, type`,
    ),
    since(
      `SELECT day FROM visit_counts
       WHERE day >= ? AND name = 'writes' AND n >= ${MAX_WRITES} ORDER BY day`,
    ),
    env.DB.prepare(
      `SELECT level_id AS id, difficulty, sum(starts) AS starts,
         sum(solves) AS solves, sum(too_easy) AS tooEasy,
         sum(about_right) AS aboutRight, sum(too_hard) AS tooHard,
         sum(said_easy) AS saidEasy, sum(said_hard) AS saidHard
       FROM (
         SELECT level_id, difficulty, starts, solves, too_easy, about_right,
           too_hard, 0 AS said_easy, 0 AS said_hard
         FROM level_counts
         UNION ALL
         SELECT level_id, difficulty, 0, 0, 0, 0, 0,
           iif(vote = 'too-easy', n, 0), iif(vote = 'too-hard', n, 0)
         FROM level_votes
       ) GROUP BY level_id, difficulty`,
    ),
    // The row of the type '' is the catalogue's version.
    env.DB.prepare(
      `SELECT type, reserve AS "left" FROM level_lists
       WHERE type <> '' AND reserve <= ${LOW_RESERVE} ORDER BY reserve, type`,
    ),
  ]);
  const body = {
    today,
    days: days?.results,
    counts: counts?.results,
    plays: plays?.results,
    full: full?.results.map((row) => row.day),
    levels: await levelRows(env, (byLevel?.results ?? []) as LevelRow[]),
    reserve: reserve?.results,
  };
  return json(body, 200, NO_STORE);
}
