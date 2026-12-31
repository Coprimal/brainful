import { env as testEnv } from "cloudflare:workers";
import { beforeEach, expect, it, vi } from "vitest";
import { doorId } from "../../src/core/doors.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  draft,
  get,
  giveStars,
  idOf,
  patch,
  publish,
  signIn,
} from "./helpers.ts";

// Answers are cached: each test asks through a cache that keeps nothing.
beforeEach(() => {
  const none = { match: async () => undefined, put: async () => {} };
  vi.stubGlobal("caches", { default: none });
  return () => vi.unstubAllGlobals();
});

const page = async (id: string) => {
  const res = await get(`/api/players/${id}`);
  return [res.status, await res.json()];
};
const GONE = [404, { error: "not-found" }];

/** A player with two solves; the days they were on. */
async function solver(name: string) {
  const cookie = await signIn(name);
  const id = await idOf(cookie);
  await patch("/api/me", { nickname: name }, cookie);
  await giveStars(cookie, 7);
  const [first, second] = allLevels;
  await testEnv.DB.batch(
    [first, second].flatMap((level, i) => [
      testEnv.DB.prepare(
        `INSERT INTO solves (player_id, level_id, solved_at, duration_ms, hinted,
           submission) VALUES (?, ?, 1, 90000, 0, '"SECRET"')`,
      ).bind(id, level?.id),
      testEnv.DB.prepare(
        "INSERT INTO day_solves (player_id, day, level_id) VALUES (?, ?, ?)",
      ).bind(id, `2026-01-0${i + 1}`, level?.id),
    ]),
  );
  return { cookie, id, solved: [first, second] };
}

it("shows a player's stats, and nothing else of the account", async () => {
  const { cookie, id, solved } = await solver("Ann");
  await testEnv.DB.prepare(
    `INSERT INTO solves (player_id, level_id, solved_at, duration_ms, hinted,
       submission) VALUES (?, ?, 1, 90000, 0, 'null')`,
  )
    .bind(id, doorId(1))
    .run();
  const count = (test: (l: (typeof allLevels)[number]) => boolean) =>
    solved.filter((l) => l && test(l)).length;
  const [status, body] = await page(id);
  expect(status).toBe(200);
  const types = Object.fromEntries(
    solved.map((l) => [l?.type, count((o) => o.type === l?.type)]),
  );
  expect(body).toEqual({
    nickname: "Ann",
    stats: {
      stars: 7,
      streak: { current: 0, best: 2 },
      solved: {
        easy: count((l) => l.difficulty === "easy"),
        medium: count((l) => l.difficulty === "medium"),
        hard: count((l) => l.difficulty === "hard"),
        superhard: count((l) => l.difficulty === "superhard"),
        types,
      },
      doors: 1,
      badges: expect.arrayContaining(["first-solve", "first-no-hint"]),
    },
  });
  expect(JSON.stringify(body)).not.toContain(id);
  // The same for the player: it is what others see.
  expect(await (await get(`/api/players/${id}`, cookie)).json()).toEqual(body);
});

it("hides at once what a cache still has", async () => {
  const kept = new Map<string, Response>();
  vi.stubGlobal("caches", {
    default: {
      match: async (key: Request) => kept.get(key.url)?.clone(),
      put: async (key: Request, res: Response) => void kept.set(key.url, res),
    },
  });
  const { cookie, id } = await solver("Cat");
  const res = await get(`/api/players/${id}`);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(kept.size).toBe(1);
  await patch("/api/me", { hidden: true }, cookie);
  expect(await page(id)).toEqual(GONE);
});

it("shows no stats of a hidden player, and no page without a level", async () => {
  const { cookie, id } = await solver("Bob");
  await patch("/api/me", { hidden: true }, cookie);
  expect(await page(id)).toEqual(GONE);
  const path = await draft(cookie);
  expect(await page(id)).toEqual(GONE);
  expect((await publish(path, cookie)).status).toBe(200);
  expect(await page(id)).toEqual([200, { nickname: "Bob", stats: {} }]);
});

it("has no page for nobody", async () => {
  for (const id of [crypto.randomUUID(), "admin", "x"]) {
    expect(await page(id)).toEqual(GONE);
  }
});
