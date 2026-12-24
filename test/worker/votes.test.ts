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
const stored = async () =>
  (await testEnv.DB.prepare("SELECT * FROM level_votes").all()).results;

beforeEach(async () => {
  await testEnv.DB.batch([
    testEnv.DB.prepare("DELETE FROM level_votes"),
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

it("says so when the day's writes are spent", async () => {
  await testEnv.DB.prepare(
    "INSERT INTO visit_counts VALUES (?, 'writes', '', 40000)",
  )
    .bind(utcDay(Date.now()))
    .run();
  expect(await vote(idOf("easy"), "too-hard")).toBe(429);
  expect(await stored()).toEqual([]);
});
