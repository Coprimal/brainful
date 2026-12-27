import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { allLevels } from "../../src/worker/levels.ts";
import { board, get } from "./helpers.ts";

const NOW = Date.UTC(2027, 0, 6, 12);
const HOUR = 3_600_000;
const { type } = board;
const ofType = allLevels.filter((l) => l.type === type);
const easy = ofType.find((l) => l.difficulty === "easy") ?? board;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  const none = { match: async () => undefined, put: async () => {} };
  vi.stubGlobal("caches", { default: none });
  await testEnv.DB.batch([
    testEnv.DB.prepare("DELETE FROM level_counts"),
    testEnv.DB.prepare("DELETE FROM level_fits WHERE type <> ''"),
    testEnv.DB.prepare("UPDATE level_fits SET at = 0"),
  ]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const setPlays = (id: string, starts: number, solves: number) =>
  testEnv.DB.prepare(
    `INSERT OR REPLACE INTO level_counts (level_id, difficulty, starts, solves)
     VALUES (?, 'medium', ?, ?)`,
  )
    .bind(id, starts, solves)
    .run();

const served = async () => {
  const res = await get(`/api/difficulty?type=${type}`);
  expect(res.status).toBe(200);
  const { levels } = (await res.json()) as {
    levels: { id: string; d: number; n: number }[];
  };
  return levels;
};

it("serves a level that is often abandoned above its neighbours", async () => {
  for (const { id } of ofType) await setPlays(id, 40, id === easy.id ? 4 : 30);
  const levels = await served();
  expect(levels.map((l) => l.id)).toEqual(ofType.map((l) => l.id));
  const [hardest] = [...levels].sort((a, b) => b.d - a.d);
  expect(hardest).toMatchObject({ id: easy.id, n: 40 });
});

it("fits new totals only after an hour", async () => {
  const starts = async () => (await served()).find((l) => l.id === board.id)?.n;
  await setPlays(board.id, 10, 5);
  expect(await starts()).toBe(10);
  await setPlays(board.id, 20, 5);
  vi.setSystemTime(NOW + HOUR - 1);
  expect(await starts()).toBe(10);
  vi.setSystemTime(NOW + HOUR);
  expect(await starts()).toBe(20);
});

it("knows only the puzzle types", async () => {
  for (const query of ["", "?type=", "?type=toString"]) {
    expect((await get(`/api/difficulty${query}`)).status).toBe(404);
  }
});
