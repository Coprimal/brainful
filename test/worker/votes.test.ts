import { env as testEnv } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { utcDay } from "../../src/core/day.ts";
import type { Difficulty } from "../../src/core/level.ts";
import { allLevels } from "../../src/worker/levels.ts";
import { get, post, signIn } from "./helpers.ts";

const idOf = (difficulty: Difficulty) =>
  allLevels.find((l) => l.difficulty === difficulty)?.id ?? "";
const vote = async (levelId: unknown, vote: unknown, cookie = "") =>
  (await post("/api/votes", { levelId, vote }, cookie)).status;
const answer = async (levelId: string, vote: string) =>
  (await post("/api/votes", { levelId, vote, solved: true })).status;
const rows = async (table: string) =>
  (await testEnv.DB.prepare(`SELECT * FROM ${table}`).all()).results;
const stored = () => rows("level_votes");

beforeEach(async () => {
  await testEnv.DB.batch([
    testEnv.DB.prepare("DELETE FROM level_votes"),
    testEnv.DB.prepare("DELETE FROM level_counts"),
    testEnv.DB.prepare("DELETE FROM visit_counts"),
  ]);
});

it("adds up the votes of guests and players", async () => {
  const id = idOf("medium");
  expect(await vote(id, "too-hard")).toBe(200);
  expect(await vote(id, "too-hard", await signIn("Voter"))).toBe(200);
  expect(await vote(id, "too-easy")).toBe(200);
  expect(await stored()).toEqual([
    { level_id: id, difficulty: "medium", vote: "too-easy", n: 1 },
    { level_id: id, difficulty: "medium", vote: "too-hard", n: 2 },
  ]);
});

it("takes only what fits the level's difficulty", async () => {
  expect(await vote(idOf("easy"), "too-easy")).toBe(400);
  expect(await vote(idOf("hard"), "too-hard")).toBe(400);
  expect(await vote("no-such-level", "too-hard")).toBe(400);
  expect(await vote(idOf("medium"), "fine")).toBe(400);
  expect((await get("/api/votes")).status).toBe(405);
  expect(await stored()).toEqual([]);

  expect(await vote(idOf("easy"), "too-hard")).toBe(200);
  expect(await vote(idOf("hard"), "too-easy")).toBe(200);
  expect(await stored()).toHaveLength(2);
});

it("keeps the answers after a solve apart from the button's votes", async () => {
  const id = idOf("medium");
  for (const say of ["too-easy", "about-right", "too-hard", "too-hard"]) {
    expect(await answer(id, say)).toBe(200);
  }
  expect(await vote(id, "about-right")).toBe(400); // only when asked
  // Any answer at any difficulty, unlike the button's votes.
  expect(await answer(idOf("easy"), "too-easy")).toBe(200);
  expect(await answer(idOf("hard"), "too-hard")).toBe(200);
  expect(await stored()).toEqual([]);
  const counts = await rows("level_counts");
  const said = (levelId: string) => counts.find((r) => r.level_id === levelId);
  expect(said(id)).toMatchObject({
    starts: 0,
    too_easy: 1,
    about_right: 1,
    too_hard: 2,
  });
  expect(said(idOf("easy"))).toMatchObject({ too_easy: 1, too_hard: 0 });
  expect(said(idOf("hard"))).toMatchObject({ too_easy: 0, too_hard: 1 });
});

it("says so when the day's writes are spent", async () => {
  await testEnv.DB.prepare(
    "INSERT INTO visit_counts VALUES (?, 'writes', '', 40000)",
  )
    .bind(utcDay(Date.now()))
    .run();
  expect(await vote(idOf("easy"), "too-hard")).toBe(429);
  expect(await answer(idOf("easy"), "about-right")).toBe(429);
  expect(await stored()).toEqual([]);
  expect(await rows("level_counts")).toEqual([]);
});
