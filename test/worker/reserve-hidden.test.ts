import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { SOLVE_STARS } from "../../src/core/economy/rules.ts";
import type { Level, LevelEntry } from "../../src/core/level.ts";
import { insertLevel, refresh } from "../../src/core/level-rows.ts";
import { catalogue } from "../../src/worker/catalogue.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  board,
  get,
  play,
  post,
  progress,
  put,
  signIn,
  solutionOf,
} from "./helpers.ts";

// The real clock, and a type of its own for each case: nothing can delete a
// published level between them. The first case needs the empty table.

const PAST = "2026-01-02";
const GUESS = 0.25;

/**
 * Puts `count` levels of the type into D1, all with the board of a hand-made
 * one, and publishes the first `published` of them on a past day.
 */
async function seed(type: string, count: number, published: number) {
  const made = allLevels.find((l) => l.type === type) as Level;
  const levels = Array.from({ length: count }, (_, i) => ({
    ...made,
    id: `gen-${type}-${String(i + 1).padStart(4, "0")}`,
    no: 101 + i,
  }));
  const rows = levels.map((level) =>
    insertLevel({ ...level, effort: 1, guess: GUESS, key: level.id, level }),
  );
  const release = {
    sql: "UPDATE levels SET added = ? WHERE type = ? AND no <= ?",
    params: [PAST, type, String(100 + published)],
  };
  await env.DB.batch(
    [...rows, release, ...refresh(type)].map(({ sql, params }) =>
      env.DB.prepare(sql).bind(...params),
    ),
  );
  return levels as [Level, ...Level[]];
}

const idsNow = async () => (await catalogue(env)).all.map((l) => l.id);

const listed = async (type: string) => {
  const res = await get(`/api/levels?type=${type}`);
  expect(res.status).toBe(200);
  const [, age] =
    /^private, max-age=(\d+)$/.exec(res.headers.get("Cache-Control") ?? "") ??
    [];
  expect(Number(age)).toBeGreaterThanOrEqual(0);
  expect(Number(age)).toBeLessThanOrEqual(300);
  return ((await res.json()) as { levels: LevelEntry[] }).levels;
};

it("has the hand-made levels alone while the table is empty", async () => {
  const { all } = await catalogue(env);
  expect(all).toEqual(
    allLevels.map(({ id, type, difficulty, no, added, timeLimit, effort }) => ({
      id,
      type,
      difficulty,
      no,
      added,
      timeLimit,
      effort,
    })),
  );
  expect((await catalogue(env)).all).toBe(all);
  expect(await listed(board.type)).toEqual([]);
});

it("shows a reserve level nowhere", async () => {
  const [open, reserve] = (await seed("sums", 2, 1)) as [Level, Level];
  expect(await idsNow()).toContain(open.id);
  expect(await idsNow()).not.toContain(reserve.id);
  expect((await listed("sums")).map((l) => l.id)).toEqual([open.id]);
  expect(await listed("unknown")).toEqual([]);
  // The list of all types is gone.
  expect((await get("/api/levels")).status).toBe(400);

  const cookie = await signIn("Curious");
  /** What the three addresses that take an id say about it. */
  const answers = async (id: string) => [
    (await get(`/api/levels/${id}`)).status,
    (await post("/api/attempts", { levelId: id }, cookie)).status,
    (await put(`/api/favorites/${id}`, {}, cookie)).status,
  ];
  expect(await answers(open.id)).toEqual([200, 200, 200]);
  expect(await answers(reserve.id)).toEqual([404, 404, 404]);
  // Hand-made levels are static files.
  for (const id of [reserve.id, board.id]) {
    const res = await get(`/api/levels/${id}`);
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  }
});

it("lists, serves and counts a published level like a hand-made one", async () => {
  // No reserve: a solve near the end of a type may release some of it.
  const [level] = await seed("latin", 1, 1);
  const { id, type, no, difficulty } = level;
  expect(await listed("latin")).toEqual([
    { id, type, no, difficulty, added: PAST, guess: GUESS },
  ]);
  const { level: served } = (await (await get(`/api/levels/${id}`)).json()) as {
    level: Level;
  };
  expect(served).toMatchObject({ id, no, added: PAST, data: level.data });

  const cookie = await signIn("Solver");
  const base = SOLVE_STARS[difficulty];
  // It may be the Puzzle of the Day, which pays more in a row of its own.
  expect(await play(cookie, served)).toMatchObject({
    ok: true,
    earned: { base, noHint: 1 },
  });
  const now = await progress(cookie);
  expect(now.ledger).toContainEqual(
    expect.objectContaining({ id: `earn:${id}`, amount: base + 1 }),
  );
  expect(now.solves).toMatchObject({ [id]: { submission: solutionOf(level) } });
  expect(Object.values(now.daySolves)).toEqual([[id]]);
});

it("follows the lists also when their version goes down", async () => {
  const [level] = await seed("pyramid", 1, 1);
  expect(await idsNow()).toContain(level.id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM level_lists WHERE type = 'pyramid'"),
    env.DB.prepare("UPDATE level_lists SET rev = rev - 1 WHERE type = ''"),
  ]);
  expect(await idsNow()).not.toContain(level.id);
});
