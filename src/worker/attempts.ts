import { z } from "zod";
import { isDay, utcDay } from "../core/day.ts";
import { doorNo } from "../core/doors.ts";
import { puzzleOfDay } from "../core/economy/daily.ts";
import { timeSpend } from "../core/economy/ledger.ts";
import { TIME_BONUS_MS } from "../core/economy/rules.ts";
import { earnedOf, solveEntries } from "../core/economy/solve.ts";
import { LevelId } from "../core/level.ts";
import { levelType } from "../core/registry.ts";
import {
  badRequest,
  GuideMs,
  json,
  logError,
  notFound,
  parseBody,
  randomToken,
} from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { playableLevel, playedLevel } from "./doors.ts";
import { addEarns, addSpends, hasRow, readGame } from "./economy.ts";
import type { Call } from "./play.ts";
import { fewLeft, nearEnd, type Send } from "./release.ts";

// Plays. The clock, the time limit, the check and the stars are all the
// server's; the client only sends its solution, and how long its clock stood
// while the guide was open.

/** The network's share of a timed play: the player saw time left. */
const GRACE_MS = 3000;

type Attempt = {
  level_id: string;
  started_at: number;
  deadline: number | null;
  extensions: number;
  daily_day: string | null;
};

const find = ({ env, player, id }: Call) =>
  env.DB.prepare(
    `SELECT level_id, started_at, deadline, extensions, daily_day
     FROM attempts WHERE player_id = ? AND id = ?`,
  )
    .bind(player.id, id)
    .first<Attempt>();

/**
 * Mails the owner; does nothing until both addresses are set. `NOTICE_TO` may
 * hold several addresses, with commas between them.
 */
const mailer =
  ({ NOTICES, NOTICE_TO, NOTICE_FROM: from }: Env): Send =>
  async (subject, text) => {
    const to = (NOTICE_TO ?? "").split(",").flatMap((a) => a.trim() || []);
    if (to.length && from) await NOTICES.send({ from, to, subject, text });
  };

const Start = z.object({
  levelId: LevelId,
  dailyDay: z.string().refine(isDay).optional(),
});

/**
 * `POST /api/attempts` `{ levelId, dailyDay? }` → `{ id }`: a fresh clock. A
 * locked door is 404, so a play of a door is always of an open one. `dailyDay`
 * is ignored for a door: that is never opened from the archive.
 */
export async function startAttempt({ request, env, player }: Call) {
  const body = await parseBody(request, Start);
  if (!body) return badRequest();
  const { levelId } = body;
  const level = await playableLevel(env, player.id, levelId);
  if (!level) return notFound();
  const id = randomToken();
  const now = Date.now();
  const deadline = level.timeLimit ? now + level.timeLimit * 1000 : null;
  const dailyDay = doorNo(levelId) === null ? (body.dailyDay ?? null) : null;
  await env.DB.prepare(
    `INSERT OR REPLACE INTO attempts
     (player_id, level_id, id, started_at, deadline, daily_day)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(player.id, levelId, id, now, deadline, dailyDay)
    .run();
  return json({ id });
}

const Submit = z.object({ submission: z.unknown(), guideMs: GuideMs });

/**
 * `POST /api/attempts/:id/submit` `{ submission, guideMs? }` →
 * `{ ok: true, earned, durationMs }` or `{ ok: false, reason }`. The client also
 * sends what it knows to be lost (a wrong board, or null once the time is up):
 * a refusal is what counts as a fail. A door's solve is also one of the level
 * behind it, which alone earns; until then only the door is named.
 */
export async function submitAttempt(call: Call) {
  const { request, env, player } = call;
  const body = await parseBody(request, Submit);
  if (!body) return badRequest();
  const attempt = await find(call);
  const level = attempt && (await playedLevel(env, attempt.level_id));
  if (!attempt || !level) return notFound();
  const playedId = attempt.level_id; // the door's, at a door
  const at = Date.now();
  const refuse = async (reason: "time-up" | "wrong") => {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO fails (player_id, level_id, at) VALUES (?, ?, ?)",
    )
      .bind(player.id, playedId, at)
      .run();
    return json({ ok: false, reason });
  };
  const { submission, guideMs } = body;
  if (attempt.deadline !== null && at > attempt.deadline + guideMs + GRACE_MS) {
    return refuse("time-up");
  }
  if (!levelType(level.type)?.verify(level, submission).ok) {
    return refuse("wrong");
  }

  const [{ live, ...game }, { all, ofType, reserve }] = await Promise.all([
    readGame(env, player.id),
    catalogue(env),
  ]);
  const { ledger } = game;
  const hinted = ledger.some(
    (e) =>
      e.reason === "hint" && (e.levelId === playedId || e.levelId === level.id),
  );
  const ownsArchive = ledger.some((e) => e.id === "archive");
  const solve = {
    level,
    at,
    hinted,
    dailyDay: ownsArchive ? (attempt.daily_day ?? undefined) : undefined,
  };
  const solved = ledger.some((e) => e.id === `earn:${level.id}`);
  const rows = solveEntries(solve, { levels: all, solved, ...game });
  // A trio or streak that needs imported solves or freezes pays, but not on
  // the weekly board: it is not there without them.
  const own = new Set(
    solveEntries(solve, { levels: all, solved, ...live }).map((e) => e.id),
  );
  const earns = rows.map((row) => ({
    ...row,
    imported: own.has(row.id) ? (0 as const) : (1 as const),
  }));
  const today = utcDay(at);
  const durationMs = Math.max(0, at - attempt.started_at - guideMs);
  const isDaily = puzzleOfDay(all, today)?.id === level.id;
  await env.DB.batch([
    addEarns(env, player.id, earns),
    ...[...new Set([playedId, level.id])].map((id) =>
      env.DB.prepare(
        `INSERT OR IGNORE INTO solves
         (player_id, level_id, solved_at, duration_ms, hinted, submission)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(
        player.id,
        id,
        at,
        durationMs,
        hinted ? 1 : 0,
        JSON.stringify(submission),
      ),
    ),
    env.DB.prepare(
      `INSERT INTO day_solves (player_id, day, level_id) VALUES (?, ?, ?)
       ON CONFLICT DO UPDATE SET imported = 0`,
    ).bind(player.id, today, level.id),
    ...(isDaily
      ? [
          env.DB.prepare(
            `INSERT OR IGNORE INTO daily_times (day, player_id, duration_ms)
             VALUES (?, ?, ?)`,
          ).bind(today, player.id, durationMs),
        ]
      : []),
    env.DB.prepare("DELETE FROM attempts WHERE player_id = ? AND id = ?").bind(
      player.id,
      call.id,
    ),
  ]);
  // Only a type with generated levels has a reserve to open. A replay counts too.
  if (reserve.has(level.type)) {
    try {
      if (fewLeft(ofType(level.type), level.id, ledger)) {
        await nearEnd(env, level.type, today, mailer(env));
      }
    } catch (e) {
      logError(e); // the solve is stored and counts
    }
  }
  return json({ ok: true, earned: earnedOf(rows, hinted), durationMs });
}

/** `POST /api/attempts/:id/extend`: 30 more seconds, from now when it is over. */
export async function extendAttempt(call: Call) {
  const { env, player, id } = call;
  const attempt = await find(call);
  if (!attempt || attempt.deadline === null) return notFound();
  const now = Date.now();
  const n = attempt.extensions + 1;
  const row = timeSpend(id, n, now);
  const [, moved, paid] = await env.DB.batch([
    addSpends(env, player.id, [row]),
    // Once per payment, also when two requests race.
    env.DB.prepare(
      `UPDATE attempts SET extensions = ?1, deadline = max(deadline, ?2) + ?3
       WHERE player_id = ?4 AND id = ?5 AND extensions = ?1 - 1
         AND EXISTS (SELECT 1 FROM ledger WHERE player_id = ?4 AND id = ?6)`,
    ).bind(n, now, TIME_BONUS_MS, player.id, id, row.id),
    hasRow(env, player.id, row.id),
  ]);
  if (moved?.meta.changes === 1) return json({ ok: true });
  return paid?.results.length === 0
    ? json({ ok: false, reason: "stars" })
    : json({ error: "conflict" }, 409);
}
