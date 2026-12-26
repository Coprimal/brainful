import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  difficultyOf,
  estimate,
  isLong,
  MODEL,
  OPEN_MS,
  type Outcome,
  outcomeOf,
  SIZE,
  unplayed,
} from "../../src/core/iq.ts";
import type { Difficulty, Level } from "../../src/core/level.ts";
import { levelType } from "../../src/core/registry.ts";
import worker from "../../src/worker/index.ts";
import { allLevels } from "../../src/worker/levels.ts";
import { get, idOf, JSON_HEADERS, post, signIn, withEnv } from "./helpers.ts";

const { DB } = testEnv;
const NOW = Date.UTC(2027, 0, 6, 12); // a Wednesday
const WEEK = 7 * 86_400_000;
const GRACE = 3000;
const setNow = (ms: number) => vi.setSystemTime(ms);

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: NOW }));
afterEach(() => vi.useRealTimers());

type Done = { type: string; outcome: Outcome; ms: number };
type State = {
  id: string;
  size: number;
  n: number;
  closesAt: number | null;
  done: Done[];
  card?: { type: string; limit: number; once?: true };
  running?: { type: string; data: unknown; leftMs: number; once?: true };
};
type Trend = { change: number; margin: number; clear: boolean } | null;
type Result = { score: number; size: number; done: Done[]; trend: Trend };
type Reply = { ok?: boolean; test: State | null; result: Result | null };
type Overview = {
  test: State | null;
  next: string | null;
  last: Result | null;
  history: { score: number; played: number }[];
  trend: Trend;
};

/** Every answer of the API so far, as text. */
let said: string[] = [];
async function json<T>(asked: Promise<Response>): Promise<T> {
  const res = await asked;
  const text = await res.text();
  expect([res.status, text]).toEqual([200, text]);
  said.push(text);
  return JSON.parse(text) as T;
}

const view = (cookie: string) => json<Overview>(get("/api/iq", cookie));
const startIt = (cookie: string, id: string, n: number) =>
  json<Reply>(post(`/api/iq/${id}/start`, { n }, cookie));
const answer = (cookie: string, id: string, n: number, submission: unknown) =>
  json<Reply>(post(`/api/iq/${id}/answer`, { n, submission }, cookie));
const pause = (cookie: string, id: string, n: number) =>
  json<{ pauseMs: number }>(post(`/api/iq/${id}/pause`, { n }, cookie));
const PAUSE = 5 * 60_000; // the most
const SKIP = null;
const WRONG = {};

async function open(cookie: string): Promise<State> {
  const { test } = await json<Reply>(post("/api/iq", {}, cookie));
  if (!test) throw new Error("no test");
  return test;
}

/** Starts puzzle `n`; what is running then, with its limit in ms. */
async function begin(cookie: string, id: string, n: number) {
  const running = (await startIt(cookie, id, n)).test?.running;
  if (!running) throw new Error(`puzzle ${n} is not running`);
  const { type, data, leftMs } = running;
  return { ...running, limit: leftMs, right: levelType(type)?.solution(data) };
}

/** Starts and answers the puzzles `from` to `to`; the last reply. */
async function playOn(
  cookie: string,
  id: string,
  how: "skip" | "solve",
  from = 1,
  to = SIZE,
): Promise<Reply | undefined> {
  let reply: Reply | undefined;
  for (let n = from; n <= to; n++) {
    const { right } = await begin(cookie, id, n);
    reply = await answer(cookie, id, n, how === "solve" ? right : SKIP);
  }
  return reply;
}

const rows = async (sql: string, ...values: unknown[]) =>
  (
    await DB.prepare(sql)
      .bind(...values)
      .all()
  ).results;
const puzzlesOf = (id: string) =>
  rows("SELECT * FROM iq_puzzles WHERE test_id = ? ORDER BY n", id);
const testsOf = async (cookie: string) =>
  rows("SELECT * FROM iq_tests WHERE player_id = ?", await idOf(cookie));

/** Puts this level in the place of the test's first puzzle. */
const pin = (id: string, level: Level | undefined) =>
  rows(
    "UPDATE iq_puzzles SET level_id = ?, type = ? WHERE test_id = ? AND n = 1",
    level?.id,
    level?.type,
    id,
  );
const levelWhere = (once: boolean) =>
  allLevels.find((l) => {
    const exam = levelType(l.type)?.exam;
    return exam && Boolean(exam.once) === once;
  });
const onceLevel = levelWhere(true);

describe("one test a week", () => {
  it("refuses a second one, also with two requests at once", async () => {
    const cookie = await signIn("Iq week");
    const [one, two] = await Promise.all([open(cookie), open(cookie)]);
    expect(two).toEqual(one);
    expect(await testsOf(cookie)).toHaveLength(1);
    await playOn(cookie, one.id, "skip");

    const again = () => post("/api/iq", {}, cookie);
    for (const res of await Promise.all([again(), again()])) {
      expect([res.status, await res.json()]).toEqual([409, { error: "week" }]);
    }
    expect((await view(cookie)).next).toBe("2027-01-11");
    setNow(Date.UTC(2027, 0, 11));
    expect((await view(cookie)).next).toBeNull();
    expect((await open(cookie)).id).not.toBe(one.id);
  });

  it("drops the limit only for the local site with DEV_ADMIN", async () => {
    const cookie = await signIn("Iq local");
    await playOn(cookie, (await open(cookie)).id, "skip");
    const ask = async (host: string, env: Env) =>
      (
        await worker.fetch(
          new Request(`${host}/api/iq`, {
            method: "POST",
            headers: { ...JSON_HEADERS, Cookie: cookie },
            body: "{}",
          }),
          env,
        )
      ).status;
    const local = "http://localhost:5173";
    const admin = withEnv({ DEV_ADMIN: "1" });
    expect(await ask(local, withEnv())).toBe(409);
    expect(await ask("https://brainful.example", admin)).toBe(409);
    expect(await ask(local, admin)).toBe(200);
  });
});

describe("a puzzle", () => {
  it("stays open after a wrong answer, and a right one closes it once", async () => {
    const cookie = await signIn("Iq once");
    const { id } = await open(cookie);
    await pin(id, levelWhere(false));
    const { limit, right, data } = await begin(cookie, id, 1);
    expect(await answer(cookie, id, 1, WRONG)).toEqual({
      ok: false,
      reason: "wrong",
    });
    // Just under a quarter of the limit.
    setNow(NOW + limit / 4 - 1);
    const { test } = await startIt(cookie, id, 1);
    expect(test?.running).toMatchObject({ data, leftMs: limit * 0.75 + 1 });

    const both = [right, right].map((s) => answer(cookie, id, 1, s));
    const [first, second] = await Promise.all(both);
    expect(first).toMatchObject({ ok: true, result: null, test: { n: 2 } });
    expect(first?.test?.done).toMatchObject([
      { outcome: 3, ms: limit / 4 - 1 },
    ]);
    expect(second).toEqual(first);
    expect(await answer(cookie, id, 1, SKIP)).toEqual(first);
    expect(await puzzlesOf(id)).toHaveLength(2);
  });

  it("is not touched by an answer before its Start", async () => {
    const cookie = await signIn("Iq early");
    const { id } = await open(cookie);
    const before = [await testsOf(cookie), await puzzlesOf(id)];
    for (const n of [1, 2]) {
      const { ok, test } = await answer(cookie, id, n, SKIP);
      expect([ok, test?.n, test?.card !== undefined]).toEqual([true, 1, true]);
    }
    expect([await testsOf(cookie), await puzzlesOf(id)]).toEqual(before);
  });

  it("counts within 3 s after its limit, and not later", async () => {
    const cookie = await signIn("Iq late");
    const { id } = await open(cookie);
    const one = await begin(cookie, id, 1);
    let now = NOW + one.limit + GRACE;
    setNow(now);
    expect((await view(cookie)).test?.running?.leftMs).toBe(0);
    const { test } = await answer(cookie, id, 1, one.right);
    expect(test?.done).toMatchObject([{ outcome: 1 }]);

    const two = await begin(cookie, id, 2);
    now += two.limit + GRACE + 1;
    setNow(now);
    const late = await answer(cookie, id, 2, two.right);
    expect(late.test?.done[1]).toMatchObject({ outcome: 0, ms: two.limit });
  });

  it("has a clock that stands while the guide is open", async () => {
    const cookie = await signIn("Iq guide");
    const { id } = await open(cookie);
    const one = await begin(cookie, id, 1);
    setNow(NOW + 1000);
    await pause(cookie, id, 1);
    setNow(NOW + 1000 + PAUSE / 2);
    await pause(cookie, id, 1); // asked again, it still stands
    setNow(NOW + 1000 + PAUSE);
    const { test } = await startIt(cookie, id, 1);
    expect(test?.running?.leftMs).toBe(one.limit - 1000);
    setNow(NOW + 2000 + PAUSE);
    const reply = await answer(cookie, id, 1, one.right);
    expect(reply.test?.done).toMatchObject([{ outcome: 3, ms: 2000 }]);
  });

  it("has a clock that stands for 5 minutes at most, in all", async () => {
    const cookie = await signIn("Iq long guide");
    const { id } = await open(cookie);
    const one = await begin(cookie, id, 1);
    expect(await pause(cookie, id, 1)).toEqual({ pauseMs: PAUSE });
    setNow(NOW + PAUSE + 1000);
    const { test } = await startIt(cookie, id, 1);
    expect(test?.running?.leftMs).toBe(one.limit - 1000);
    expect(await pause(cookie, id, 1)).toEqual({ pauseMs: 0 });
    setNow(NOW + PAUSE + 2000);
    const later = await startIt(cookie, id, 1);
    expect(later.test?.running?.leftMs).toBe(one.limit - 2000);
  });

  it("of a type with one answer is closed by a wrong one", async () => {
    const cookie = await signIn("Iq one answer");
    const { id } = await open(cookie);
    await pin(id, onceLevel);
    expect((await view(cookie)).test?.card?.once).toBe(true);
    expect((await begin(cookie, id, 1)).once).toBe(true);
    // Without an answer nothing is final.
    expect((await post(`/api/iq/${id}/answer`, { n: 1 }, cookie)).status).toBe(
      400,
    );
    setNow(NOW + 5000);
    const reply = await answer(cookie, id, 1, WRONG);
    expect(reply).toMatchObject({ ok: true, result: null, test: { n: 2 } });
    expect(reply.test?.done).toMatchObject([{ outcome: 0, ms: 5000 }]);
    expect(await answer(cookie, id, 1, WRONG)).toEqual(reply);
  });
});

describe("the end of a test", () => {
  it("comes 24 hours after the first Start, whenever that is seen", async () => {
    const cookie = await signIn("Iq left");
    const { id } = await open(cookie);
    const { right } = await begin(cookie, id, 1);
    await answer(cookie, id, 1, right);
    const closesAt = NOW + OPEN_MS;
    setNow(closesAt - 10_000);
    expect(await begin(cookie, id, 2)).toMatchObject({ leftMs: 10_000 });
    setNow(closesAt + GRACE);
    expect((await view(cookie)).test?.running?.leftMs).toBe(0);

    setNow(closesAt + 2 * WEEK);
    const { test, last, history } = await view(cookie);
    expect(test).toBeNull();
    expect(last?.done).toMatchObject([
      { outcome: 3 },
      { outcome: 0, ms: 10_000 },
    ]);
    // The puzzles never seen count as not solved: well under half.
    expect(last?.score).toBeLessThan(40);
    expect(history).toMatchObject([{ played: 2, size: SIZE }]);
    expect(await testsOf(cookie)).toMatchObject([{ finished_at: closesAt }]);
  });

  it("does not wait for a clock that stands", async () => {
    const cookie = await signIn("Iq guide left open");
    const { id } = await open(cookie);
    const { limit } = await begin(cookie, id, 1);
    setNow(NOW + 1000);
    await pause(cookie, id, 1);
    setNow(NOW + OPEN_MS + GRACE + 1);
    const { test, last } = await view(cookie);
    expect(test).toBeNull();
    expect(last?.done).toMatchObject([{ outcome: 0, ms: limit }]);
  });

  it("is one result for all requests that bring it about", async () => {
    const cookie = await signIn("Iq race");
    const { id } = await open(cookie);
    await playOn(cookie, id, "skip", 1, SIZE - 1);
    const { limit, right } = await begin(cookie, id, SIZE);
    setNow(NOW + limit + GRACE + 1);
    const [a, b, c] = await Promise.all([
      startIt(cookie, id, SIZE),
      answer(cookie, id, SIZE, right),
      view(cookie),
    ]);
    expect(a.test).toBeNull();
    expect(a.result?.done).toHaveLength(SIZE);
    expect(b.result).toEqual(a.result);
    expect(c.last).toEqual(a.result);

    // The same with answers that differ: one of them wins for both.
    setNow(NOW + WEEK);
    const next = await open(cookie);
    await playOn(cookie, next.id, "skip", 1, SIZE - 1);
    const last = await begin(cookie, next.id, SIZE);
    const [d, e] = await Promise.all([
      answer(cookie, next.id, SIZE, last.right),
      answer(cookie, next.id, SIZE, SKIP),
    ]);
    expect(d.result?.done).toHaveLength(SIZE);
    expect(e.result).toEqual(d.result);
    expect(await answer(cookie, next.id, SIZE, SKIP)).toEqual(d);
  });

  it("keeps in its rows all that its result came from", async () => {
    const cookie = await signIn("Iq kept");
    const whole = await open(cookie);
    // Solved at a quarter of the limit, at half of it, and at once: 2, 1, 3.
    const solved: [outcome: number, ms: number, limit: number][] = [];
    let at = NOW;
    for (const [outcome, part] of [
      [2, 0.25],
      [1, 0.5],
      [3, 0],
    ]) {
      const n = solved.length + 1;
      const { limit, right } = await begin(cookie, whole.id, n);
      at += limit * part;
      setNow(at);
      await answer(cookie, whole.id, n, right);
      solved.push([outcome, limit * part, limit]);
    }
    await playOn(cookie, whole.id, "skip", 4, SIZE);
    // And one that its 24 hours cut short, after two puzzles.
    setNow(NOW + WEEK);
    const cut = await open(cookie);
    await playOn(cookie, cut.id, "solve", 1, 2);
    setNow(NOW + WEEK + OPEN_MS + GRACE + 1);
    await view(cookie);

    type Kept = {
      label: Difficulty;
      difficulty: number;
      outcome: Outcome;
      limit_s: number;
      duration_ms: number;
    };
    const tests = await testsOf(cookie);
    expect(tests).toHaveLength(2);
    for (const { id, size, theta, se, model } of tests) {
      const all = (await puzzlesOf(id as string)) as Kept[];
      const closed = all.filter((p) => p.outcome !== null);
      expect(closed).toHaveLength(id === cut.id ? 2 : SIZE);
      if (id === whole.id) {
        const kept = closed.slice(0, solved.length);
        expect(
          kept.map((p) => [p.outcome, p.duration_ms, p.limit_s * 1000]),
        ).toEqual(solved);
      }
      // Worked out again from the rows alone, as a new way of scoring would.
      // The puzzles a test never got to count as not solved: it ends short
      // only by its 24 hours, as long as there are more types than puzzles.
      const left = unplayed(closed.at(-1), (size as number) - closed.length);
      const again = estimate([
        ...closed,
        ...left.map((label) => ({
          difficulty: difficultyOf({ difficulty: label }),
          outcome: 0 as const,
        })),
      ]);
      expect([theta, se, model]).toEqual([again.theta, again.se, MODEL]);
      for (const { outcome, duration_ms, limit_s } of closed) {
        if (outcome > 0) {
          expect(outcomeOf(duration_ms, limit_s * 1000)).toBe(outcome);
        }
      }
    }
  });

  it("goes by the size stored with the test, also one above today's", async () => {
    const cookie = await signIn("Iq longer");
    const { id } = await open(cookie);
    await rows("UPDATE iq_tests SET size = ? WHERE id = ?", SIZE + 1, id);
    const reply = await playOn(cookie, id, "skip", 1, SIZE + 1);
    expect(reply?.test).toBeNull();
    expect(reply?.result).toMatchObject({ size: SIZE + 1 });
    expect(reply?.result?.done).toHaveLength(SIZE + 1);
  });

  it("gives a trend, names no level and leaves normal play alone", async () => {
    said = [];
    const cookie = await signIn("Iq whole");
    const first = await open(cookie);
    const low = (await playOn(cookie, first.id, "skip"))?.result;
    setNow(NOW + WEEK);
    const second = await open(cookie);
    const high = (await playOn(cookie, second.id, "solve"))?.result;
    const { trend, last, history } = await view(cookie);
    expect(last).toEqual(high);
    expect(history.map((t) => t.score)).toEqual([low?.score, high?.score]);
    expect(high?.trend).toEqual(trend);
    expect(trend?.change).toBeGreaterThan(0);
    expect(trend?.clear).toBe(true);

    const all = [first, second].map(({ id }) => puzzlesOf(id));
    const puzzles = (await Promise.all(all)).flat();
    expect(puzzles).toHaveLength(2 * SIZE);
    // At most one long puzzle, also when every answer asks for a hard one.
    const long = (await puzzlesOf(second.id)).filter((p) =>
      isLong(Number(p.limit_s)),
    );
    expect(long.length).toBeLessThanOrEqual(1);
    const texts = said.join("\n");
    for (const { level_id, seed } of puzzles) {
      expect(texts).not.toContain(`"${level_id}"`);
      expect(texts).not.toContain(seed);
    }
    // Beside its board, only these are told of a puzzle.
    const plain = texts.replaceAll(/"data":.*?,"leftMs"/g, '"leftMs"');
    const keys = new Set([...plain.matchAll(/"(\w+)":/g)].map(([, k]) => k));
    for (const key of ["levelId", "level_id", "no", "label", "difficulty"]) {
      expect(keys).not.toContain(key);
    }

    const id = await idOf(cookie);
    for (const table of [
      "ledger",
      "solves",
      "day_solves",
      "fails",
      "attempts",
    ]) {
      const kept = await rows(`SELECT * FROM ${table} WHERE player_id = ?`, id);
      expect(kept, table).toEqual([]);
    }
  });
});

it("a test is its player's only", async () => {
  const cookie = await signIn("Iq mine");
  const other = await signIn("Iq other");
  const { id } = await open(cookie);
  const before = await puzzlesOf(id);
  for (const [path, body] of [
    [`/api/iq/${id}/start`, { n: 1 }],
    [`/api/iq/${id}/answer`, { n: 1, submission: SKIP }],
  ] as const) {
    expect((await post(path, body, other)).status).toBe(404);
    expect((await post(path, body)).status).toBe(401);
  }
  expect((await get("/api/iq")).status).toBe(401);
  expect((await post("/api/iq")).status).toBe(401);
  expect((await view(other)).test).toBeNull();
  expect(await puzzlesOf(id)).toEqual(before);
});
