import { z } from "zod";
import { addDays, utcDay, weekStart } from "../core/day.ts";
import { typePrice } from "../core/economy/rules.ts";
import {
  averageOf,
  boardFrom,
  difficultyOf,
  estimate,
  type Finished,
  isLong,
  MODEL,
  marginOf,
  nextStep,
  OPEN_MS,
  type Outcome,
  outcomeOf,
  pickLevel,
  SIZE,
  scoreOf,
  trendOf,
  unplayed,
} from "../core/iq.ts";
import { type Ranked, ranked } from "../core/level.ts";
import { levelType } from "../core/registry.ts";
import { limitOf, variantOf, varies } from "../core/vary.ts";
import { localAdmin } from "./admin.ts";
import { json, NO_STORE, parseBody, randomToken } from "./api.ts";
import { allLevels, levels } from "./levels.ts";
import type { Call } from "./play.ts";

// The weekly IQ test. Its rules are in src/core/iq.ts; here are the clock and
// the rows. Every write holds only for the state it was worked out from, and
// every answer is read back after it: of two requests at once one wins, and
// both tell the same. Nothing here touches stars, solves or fails.

/** The network's share, as for the timed plays of attempts.ts. */
const GRACE_MS = 3000;

/** How long a puzzle's clock may stand while the guide is open, in all. */
const MAX_PAUSE_MS = 5 * 60_000;

/** Settling can lose to another request: then again, at most twice. */
const ROUNDS = 3;

const answer = (body: unknown, status = 200) => json(body, status, NO_STORE);
const refuse = (error: string, status: number) => answer({ error }, status);
const notFound = () => refuse("not-found", 404);
const badRequest = () => refuse("bad-request", 400);

type Test = {
  id: string;
  week: string;
  size: number;
  startedAt: number | null;
  finishedAt: number | null;
  theta: number | null;
  se: number | null;
  /** How many of its puzzles were started and are closed. */
  played: number;
};
type Puzzle = {
  testId: string;
  n: number;
  levelId: string;
  type: string;
  label: Ranked;
  difficulty: number;
  seed: string;
  limitS: number;
  startedAt: number | null;
  outcome: Outcome | null;
  durationMs: number | null;
  /** How long its clock has stood. */
  pausedMs: number;
};
type Running = Puzzle & { startedAt: number; outcome: null };
type Closed = Puzzle & { outcome: Outcome; durationMs: number };

const isFinished = (t: Test): t is Test & Finished => t.finishedAt !== null;
const isRunning = (p: Puzzle): p is Running =>
  p.startedAt !== null && p.outcome === null;
const isClosed = (p: Puzzle): p is Closed => p.outcome !== null;
/** Only its ready card was shown. */
const isCard = (p: Puzzle): boolean => p.startedAt === null;

const closesAt = ({ startedAt }: Test) =>
  startedAt === null ? null : startedAt + OPEN_MS;
/** When the test ends by itself; never while nothing of it was started. */
const endOf = (test: Test) => closesAt(test) ?? Number.POSITIVE_INFINITY;
const isOver = (test: Test, now: number) => now > endOf(test) + GRACE_MS;

/**
 * Only these: `varies`, which `pickLevel` asks for, is slow. None of a type that
 * has to be bought: the test is the same for everyone.
 */
const examLevels = allLevels
  .filter(ranked)
  .filter((l) => levelType(l.type)?.exam && typePrice(l.type) === undefined);

/**
 * The level with its type's rules, or null when either is gone by now, or the
 * level is no longer in one of the test's bands.
 */
function playable({ levelId }: Puzzle) {
  const level = levels.get(levelId);
  const type = level && levelType(level.type);
  return level && ranked(level) && type?.exam
    ? { level, type, exam: type.exam }
    : null;
}

type Found = {
  /** All of the player's, the finished ones in the order they ended. */
  tests: Test[];
  /** The one that was asked for: by its id, or else the unfinished one. */
  test: Test | undefined;
  /** Those of `test`, in order. */
  puzzles: Puzzle[];
  /** Those of `test` and of the last finished one. */
  known: Puzzle[];
};

/**
 * A puzzle whose clock stood goes on first: only an open guide holds it, and a
 * player who asks for anything else has closed that, or left. The end of the
 * test does not wait, so the clock stood no longer than until then, and never
 * for more than MAX_PAUSE_MS.
 */
const STOOD = `max(0, min(?4 - paused_ms, ?1 - paused_at,
  (SELECT started_at + ?2 FROM iq_tests WHERE id = test_id) - paused_at))`;
const resume = ({ env, player }: Call, now: number) =>
  env.DB.prepare(
    `UPDATE iq_puzzles SET paused_at = NULL,
       started_at = started_at + ${STOOD}, paused_ms = paused_ms + ${STOOD}
     WHERE paused_at IS NOT NULL AND test_id IN (
       SELECT id FROM iq_tests WHERE player_id = ?3 AND finished_at IS NULL)`,
  ).bind(now, OPEN_MS, player.id, MAX_PAUSE_MS);

async function read(call: Call, now: number, id?: string): Promise<Found> {
  const { env, player } = call;
  const [, all, some] = await env.DB.batch([
    resume(call, now),
    env.DB.prepare(
      `SELECT id, week, size, started_at AS startedAt,
         finished_at AS finishedAt, theta, se,
         (SELECT count(outcome) FROM iq_puzzles WHERE test_id = t.id) AS played
       FROM iq_tests t WHERE player_id = ? ORDER BY finished_at, created_at`,
    ).bind(player.id),
    env.DB.prepare(
      `SELECT test_id AS testId, n, level_id AS levelId, type, label,
         difficulty, seed, limit_s AS limitS, started_at AS startedAt,
         outcome, duration_ms AS durationMs, paused_ms AS pausedMs
       FROM iq_puzzles WHERE test_id IN (
         SELECT id FROM iq_tests WHERE player_id = ?1 AND (
           finished_at IS NULL OR id = ?2 OR finished_at =
             (SELECT max(finished_at) FROM iq_tests WHERE player_id = ?1)))
       ORDER BY test_id, n`,
    ).bind(player.id, id ?? null),
  ]);
  const tests = (all?.results ?? []) as Test[];
  const known = (some?.results ?? []) as Puzzle[];
  const test = tests.find((t) =>
    id === undefined ? !isFinished(t) : t.id === id,
  );
  const puzzles = known.filter((p) => p.testId === test?.id);
  return { tests, test, puzzles, known };
}

type Drawn = Pick<
  Puzzle,
  "levelId" | "type" | "label" | "difficulty" | "seed" | "limitS"
>;

/** The puzzle that follows the closed ones; null when no level is left. */
async function draw(
  { env, player }: Call,
  closed: readonly Closed[],
): Promise<Drawn | null> {
  const [started, solves] = await env.DB.batch([
    env.DB.prepare(
      `SELECT p.level_id AS id, max(p.started_at) AS at
       FROM iq_tests t JOIN iq_puzzles p ON p.test_id = t.id
       WHERE t.player_id = ? AND p.started_at IS NOT NULL GROUP BY p.level_id`,
    ).bind(player.id),
    env.DB.prepare(
      "SELECT level_id AS id FROM solves WHERE player_id = ?",
    ).bind(player.id),
  ]);
  const met = (started?.results ?? []) as { id: string; at: number }[];
  const solved = (solves?.results ?? []) as { id: string }[];
  const last = closed.at(-1);
  const hadLong = closed.some((p) => isLong(p.limitS));
  const level = pickLevel({
    levels: examLevels,
    wanted: last ? nextStep(last.label, last.outcome) : "medium",
    usedTypes: new Set(closed.map((p) => p.type)),
    met: new Map(met.map(({ id, at }) => [id, at])),
    solved: new Set(solved.map(({ id }) => id)),
    canVary: (l) => {
      const exam = levelType(l.type)?.exam;
      return exam !== undefined && varies(exam, l);
    },
    barred: (l) => {
      const exam = levelType(l.type)?.exam;
      return hadLong && exam !== undefined && isLong(limitOf(exam, l));
    },
    next: Math.random,
  });
  const exam = level && levelType(level.type)?.exam;
  if (!level || !exam) return null;
  return {
    levelId: level.id,
    type: level.type,
    label: level.difficulty,
    difficulty: difficultyOf(level),
    seed: randomToken(),
    limitS: limitOf(exam, level),
  };
}

const valuesOf = (d: Drawn) => [
  d.levelId,
  d.type,
  d.label,
  d.difficulty,
  d.seed,
  d.limitS,
];

/**
 * Hands out puzzle `n`, unless there is one: only in an open test, and only
 * after the outcome its label came from (null for the first puzzle).
 */
const issue = (
  env: Env,
  testId: string,
  n: number,
  drawn: Drawn,
  now: number,
  after: Outcome | null,
) =>
  env.DB.prepare(
    `INSERT OR IGNORE INTO iq_puzzles (test_id, n, level_id, type, label,
       difficulty, seed, limit_s, issued_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
     WHERE EXISTS (SELECT 1 FROM iq_tests WHERE id = ?1 AND finished_at IS NULL)
       AND (?2 = 1 OR EXISTS (SELECT 1 FROM iq_puzzles
         WHERE test_id = ?1 AND n = ?2 - 1 AND outcome = ?10))`,
  ).bind(testId, n, ...valuesOf(drawn), now, after);

/** Another level for a puzzle nobody has seen. */
const replace = (env: Env, card: Puzzle, drawn: Drawn, now: number) =>
  env.DB.prepare(
    `UPDATE iq_puzzles SET level_id = ?4, type = ?5, label = ?6,
       difficulty = ?7, seed = ?8, limit_s = ?9, issued_at = ?10
     WHERE test_id = ?1 AND n = ?2 AND level_id = ?3 AND started_at IS NULL`,
  ).bind(card.testId, card.n, card.levelId, ...valuesOf(drawn), now);

const close = (env: Env, { testId, n, outcome, durationMs }: Closed) =>
  env.DB.prepare(
    `UPDATE iq_puzzles SET outcome = ?, duration_ms = ?
     WHERE test_id = ? AND n = ? AND outcome IS NULL
       AND started_at IS NOT NULL`,
  ).bind(outcome, durationMs, testId, n);

/** The result; `closed` must still be all there is, and nothing running. */
function finish(env: Env, test: Test, closed: readonly Closed[], now: number) {
  // Left behind: the rest counts as not solved.
  const left = isOver(test, now) ? test.size - closed.length : 0;
  const { theta, se } = estimate([
    ...closed,
    ...unplayed(closed.at(-1), left).map((difficulty) => ({
      difficulty: difficultyOf({ difficulty }),
      outcome: 0 as const,
    })),
  ]);
  return env.DB.prepare(
    `UPDATE iq_tests SET finished_at = ?2, theta = ?3, se = ?4, model = ?5
     WHERE id = ?1 AND finished_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM iq_puzzles WHERE test_id = ?1
         AND started_at IS NOT NULL AND outcome IS NULL)
       AND (SELECT group_concat(outcome, '') FROM (SELECT outcome
         FROM iq_puzzles WHERE test_id = ?1 ORDER BY n)) = ?6`,
  ).bind(
    test.id,
    Math.min(now, endOf(test)),
    theta,
    se,
    MODEL,
    closed.map((p) => p.outcome).join(""),
  );
}

/**
 * The one batch that takes the test on: closes `closing` when there is one,
 * then hands out the next puzzle or finishes the test. Null when there is
 * nothing to hand out and nothing to score.
 */
async function moveOn(
  call: Call,
  test: Test,
  puzzles: readonly Puzzle[],
  now: number,
  closing?: Closed,
): Promise<D1PreparedStatement[] | null> {
  const { env } = call;
  const closed = puzzles.filter(isClosed);
  if (closing) closed.push(closing);
  const ended = isOver(test, now) || closed.length >= test.size;
  const drawn = ended ? null : await draw(call, closed);
  // Out of levels, a test ends early, scored on what it had.
  if (!drawn && closed.length === 0) return null;
  const following = () => {
    if (!drawn) return finish(env, test, closed, now);
    const card = puzzles.find(isCard);
    if (card) return replace(env, card, drawn, now);
    const after = closed.at(-1)?.outcome ?? null;
    return issue(env, test.id, closed.length + 1, drawn, now, after);
  };
  return closing ? [close(env, closing), following()] : [following()];
}

/** What time, or a new version of the site, did to the test; null: nothing. */
async function overdue(
  call: Call,
  test: Test,
  puzzles: readonly Puzzle[],
  now: number,
): Promise<D1PreparedStatement[] | null> {
  if (isFinished(test)) return null;
  const last = puzzles.at(-1);
  const stays = !isOver(test, now) && last !== undefined && playable(last);
  if (last && isRunning(last)) {
    const timeUp = last.startedAt + last.limitS * 1000;
    if (stays && now <= timeUp + GRACE_MS) return null;
    // All of its limit, or less when the 24 hours cut it short.
    const ran = Math.min(timeUp, endOf(test), now) - last.startedAt;
    const durationMs = Math.max(0, ran);
    return moveOn(call, test, puzzles, now, {
      ...last,
      outcome: 0,
      durationMs,
    });
  }
  if (stays && isCard(last)) return null;
  return moveOn(call, test, puzzles, now);
}

/**
 * What is stored, once everything overdue is written: every route begins with
 * it. `redrawn`: the ready card's level was gone, so there is another one.
 */
async function settled(
  call: Call,
  now: number,
  id?: string,
): Promise<Found & { redrawn: boolean }> {
  const { env } = call;
  let redrawn = false;
  for (let round = 1; ; round++) {
    const found = await read(call, now, id);
    const { test, puzzles } = found;
    const writes =
      test && round <= ROUNDS ? await overdue(call, test, puzzles, now) : null;
    if (!writes) return { ...found, redrawn };
    redrawn ||= puzzles.some(isCard);
    await env.DB.batch(writes);
  }
}

const doneOf = (puzzles: readonly Puzzle[]) =>
  puzzles.filter(isClosed).map(({ type, outcome, durationMs }) => ({
    type,
    outcome,
    ms: durationMs,
  }));

/** An unfinished test as its player may see it: no level, label or seed. */
function stateOf(test: Test, puzzles: readonly Puzzle[], now: number) {
  const last = puzzles.at(-1);
  if (!last) return null;
  const { type, limitS, startedAt } = last;
  const once = levelType(type)?.exam?.once ? { once: true } : {};
  const testLeft = Math.max(0, endOf(test) - now);
  const state = {
    id: test.id,
    size: test.size,
    n: last.n,
    closesAt: closesAt(test),
    done: doneOf(puzzles),
  };
  if (startedAt === null) {
    const limit = Math.min(limitS, Math.floor(testLeft / 1000));
    return { ...state, card: { type, limit, ...once } };
  }
  // Without a board only after three lost races: the app then asks again.
  const board = playable(last);
  const left = Math.min(startedAt + limitS * 1000 - now, testLeft);
  const running = {
    type,
    prompt: board?.level.prompt ?? null,
    data: board && variantOf(board.exam, board.level, last.seed).data,
    leftMs: board ? Math.max(0, left) : 0,
    ...once,
  };
  return { ...state, running };
}

/** A finished test's result; tests after it change nothing in it. */
function resultOf(test: Test & Finished, found: Found, now: number) {
  const finished = found.tests.filter(isFinished);
  const upTo = finished.slice(0, finished.indexOf(test) + 1);
  return {
    score: scoreOf(test.theta),
    margin: marginOf(test.se),
    size: test.size,
    done: doneOf(found.known.filter((p) => p.testId === test.id)),
    average: averageOf(upTo, boardFrom(utcDay(now))),
    trend: trendOf(upTo),
  };
}

/** `{ test, result }`: the one while the test goes on, the other after it. */
const present = (test: Test, found: Found, now: number) =>
  isFinished(test)
    ? { test: null, result: resultOf(test, found, now) }
    : { test: stateOf(test, found.puzzles, now), result: null };

const mondayOf = (now: number) => weekStart(utcDay(now));

/** Whether this week's test is used; the local site has no such limit. */
const weekIsUsed = ({ request, env }: Call, tests: Test[], now: number) =>
  !localAdmin(request, env) && tests.some((t) => t.week === mondayOf(now));

/**
 * `GET /api/iq` → `{ test, next, last, history, average, trend }`: the
 * unfinished test, the Monday from which a new one is possible (null: now),
 * the latest result, and all finished tests, oldest first.
 */
export async function getIq(call: Call) {
  const now = Date.now();
  const found = await settled(call, now);
  const { tests, test, puzzles } = found;
  const finished = tests.filter(isFinished);
  const last = finished.at(-1);
  return answer({
    test: test ? stateOf(test, puzzles, now) : null,
    next: weekIsUsed(call, tests, now) ? addDays(mondayOf(now), 7) : null,
    last: last ? resultOf(last, found, now) : null,
    history: finished.map((t, i) => {
      // As it stood on that day, not as of today.
      const from = boardFrom(utcDay(t.finishedAt));
      return {
        week: t.week,
        at: t.finishedAt,
        score: scoreOf(t.theta),
        margin: marginOf(t.se),
        average: averageOf(finished.slice(0, i + 1), from)?.score ?? null,
        played: t.played,
        size: t.size,
      };
    }),
    average: averageOf(finished, boardFrom(utcDay(now))),
    trend: trendOf(finished),
  });
}

/**
 * `POST /api/iq` → `{ test }`: the open test, or a new one with its first
 * puzzle chosen; 409 `week` when this week's is used.
 */
export async function openTest(call: Call) {
  const { request, env, player } = call;
  const now = Date.now();
  const noLimit = localAdmin(request, env) ? 1 : 0;
  // A new test is read back, and so is one another request made first.
  for (let round = 1; round <= ROUNDS; round++) {
    const { tests, test, puzzles } = await settled(call, now);
    if (test) return answer({ test: stateOf(test, puzzles, now) });
    if (weekIsUsed(call, tests, now)) break;
    const drawn = await draw(call, []);
    if (!drawn) return refuse("no-level", 503);
    const id = randomToken();
    await env.DB.batch([
      // The limits are part of the insert, so two requests cannot both pass
      // them. So is the player: the account may have been deleted meanwhile.
      env.DB.prepare(
        `INSERT INTO iq_tests (id, player_id, week, size, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5
         WHERE NOT EXISTS (SELECT 1 FROM iq_tests WHERE player_id = ?2
             AND (finished_at IS NULL OR (week = ?3 AND ?6 = 0)))
           AND EXISTS (SELECT 1 FROM players WHERE id = ?2)`,
      ).bind(id, player.id, mondayOf(now), SIZE, now, noLimit),
      issue(env, id, 1, drawn, now, null),
    ]);
  }
  return refuse("week", 409);
}

// No upper bound here: a test goes by its own stored size, not by SIZE.
const N = z.int().min(1);
const Start = z.object({ n: N });

/**
 * `POST /api/iq/:id/start` `{ n }` → `{ test, result }`: starts the clock of
 * the puzzle on the ready card. Asked again, the same board and the time left.
 */
export async function startPuzzle(call: Call) {
  const { request, env, player, id } = call;
  const body = await parseBody(request, Start);
  if (!body) return badRequest();
  const now = Date.now();
  let found = await settled(call, now, id);
  const last = found.puzzles.at(-1);
  // Never a card that was drawn just now: the player has not seen it.
  if (last?.n === body.n && isCard(last) && playable(last) && !found.redrawn) {
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE iq_puzzles SET started_at = ?1
         WHERE test_id = ?2 AND n = ?3 AND started_at IS NULL
           AND outcome IS NULL AND EXISTS (SELECT 1 FROM iq_tests
             WHERE id = ?2 AND player_id = ?4 AND finished_at IS NULL)`,
      ).bind(now, id, body.n, player.id),
      // The test's first Start, and only with a puzzle started in this batch.
      env.DB.prepare(
        `UPDATE iq_tests SET started_at = ?1, week = ?2
         WHERE id = ?3 AND started_at IS NULL AND EXISTS (SELECT 1
           FROM iq_puzzles WHERE test_id = ?3 AND n = ?4 AND started_at = ?1)`,
      ).bind(now, mondayOf(now), id, body.n),
    ]);
    found = await settled(call, now, id);
  }
  return found.test ? answer(present(found.test, found, now)) : notFound();
}

/**
 * `POST /api/iq/:id/pause` `{ n }` → `{ pauseMs }`: the guide is open, so the
 * running puzzle's clock stands until the next request, but no longer than
 * `pauseMs`. Asked again, it only goes on standing.
 */
export async function pausePuzzle(call: Call) {
  const { request, env, id } = call;
  const body = await parseBody(request, Start);
  if (!body) return badRequest();
  const now = Date.now();
  const { test, puzzles } = await settled(call, now, id);
  if (!test) return notFound();
  await env.DB.prepare(
    `UPDATE iq_puzzles SET paused_at = ?1
     WHERE test_id = ?2 AND n = ?3 AND outcome IS NULL
       AND started_at IS NOT NULL`,
  )
    .bind(now, test.id, body.n)
    .run();
  const pausedMs = puzzles.find((p) => p.n === body.n)?.pausedMs ?? 0;
  return answer({ pauseMs: MAX_PAUSE_MS - pausedMs });
}

const Answer = z.object({
  n: N,
  // Null is a skip; one left out by mistake must not count as an answer.
  submission: z.unknown().refine((s) => s !== undefined),
});

/**
 * `POST /api/iq/:id/answer` `{ n, submission }` (null: a skip) →
 * `{ ok: true, test, result }`, or `{ ok: false, reason: "wrong" }` with the
 * puzzle still open. When that puzzle is not running, nothing is written.
 */
export async function answerPuzzle(call: Call) {
  const { request, env, id } = call;
  const body = await parseBody(request, Answer);
  if (!body) return badRequest();
  const now = Date.now();
  let found = await settled(call, now, id);
  const { test, puzzles } = found;
  if (!test) return notFound();
  const last = puzzles.at(-1);
  const board = last && playable(last);
  if (!isFinished(test) && last?.n === body.n && isRunning(last) && board) {
    const { level, type, exam } = board;
    const { submission } = body;
    const solved =
      submission !== null &&
      type.verify(variantOf(exam, level, last.seed), submission).ok;
    if (!solved && submission !== null && !exam.once) {
      return answer({ ok: false, reason: "wrong" });
    }
    // The time really used, also in the grace: only a time-up has the limit's.
    const durationMs = Math.max(0, now - last.startedAt);
    const outcome = solved ? outcomeOf(durationMs, last.limitS * 1000) : 0;
    const closing: Closed = { ...last, outcome, durationMs };
    const writes = await moveOn(call, test, puzzles, now, closing);
    if (writes) await env.DB.batch(writes);
    found = await settled(call, now, id);
  }
  return found.test
    ? answer({ ok: true, ...present(found.test, found, now) })
    : notFound();
}
