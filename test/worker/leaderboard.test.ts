import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { utcDay, weekStart } from "../../src/core/day.ts";
import { doorId } from "../../src/core/doors.ts";
import { puzzleOfDay } from "../../src/core/economy/daily.ts";
import { boardFrom, SCALE } from "../../src/core/iq.ts";
import { levelOf } from "../../src/worker/doors.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  get,
  idOf,
  patch,
  play,
  post,
  progress,
  signIn,
  solutionOf,
  startPlay,
  submit,
} from "./helpers.ts";

// A Wednesday. The boards are cached by path, so each test asks after its own
// changes and through a cache of its own.
const NOW = Date.UTC(2027, 0, 6, 12);
const DAY = 86_400_000;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  const none = { match: async () => undefined, put: async () => {} };
  vi.stubGlobal("caches", { default: none });
  await testEnv.DB.batch(
    [
      "players",
      "oauth_identities",
      "ledger",
      "solves",
      "attempts",
      "fails",
      "daily_times",
      "iq_tests",
      "iq_puzzles",
    ].map((table) => testEnv.DB.prepare(`DELETE FROM ${table}`)),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const daily = puzzleOfDay(allLevels, utcDay(NOW));
if (!daily) throw new Error("no daily");
const others = allLevels.filter((l) => l !== daily);
const [a, b, c] = others;
if (!a || !b || !c) throw new Error("no levels");

async function player(name: string): Promise<string> {
  const cookie = await signIn(name);
  await patch("/api/me", { nickname: name }, cookie);
  return cookie;
}
type Entry = {
  rank: number;
  nickname: string;
  avatar: string;
  value: number;
};
const board = async (name: string) =>
  ((await (await get(`/api/boards/${name}`)).json()) as { entries: Entry[] })
    .entries;
const names = async (name: string) =>
  (await board(name)).map((e) => e.nickname);
const rank = async (name: string, cookie: string) =>
  (await get(`/api/boards/${name}/me`, cookie)).json();
/** A finished IQ test of the player, `at` in epoch ms, `score` not rounded. */
const finishedIq = async (cookie: string, at: number, score: number) =>
  testEnv.DB.prepare(
    `INSERT INTO iq_tests (id, player_id, week, size, created_at, started_at,
       finished_at, theta, se, model)
     VALUES (?1, ?2, ?3, 10, ?4, ?4, ?4, ?5, 0.4, 1)`,
  )
    .bind(
      crypto.randomUUID(),
      await idOf(cookie),
      weekStart(utcDay(at)),
      at,
      SCALE.zero + (score / 100) * (SCALE.full - SCALE.zero),
    )
    .run();

it("ranks this week's stars, and all stars with imported ones", async () => {
  const ann = await player("Ann");
  const bob = await player("Bob");
  vi.setSystemTime(NOW - 7 * DAY); // last week
  for (const l of [a, b, c]) await play(ann, l);
  vi.setSystemTime(NOW);
  await play(bob, a);
  await post(
    "/api/progress/import",
    {
      solves: {
        [b.id]: { submission: solutionOf(b), at: NOW, ms: 1, hinted: false },
      },
    },
    bob,
  );
  expect(await names("stars-week")).toEqual(["Bob"]);
  expect(await names("stars-all")).toEqual(["Ann", "Bob"]);
  const [week] = await board("stars-week");
  const [, all] = await board("stars-all");
  expect(all?.value).toBe((await progress(bob)).balance);
  expect(week?.value).toBeLessThan(all?.value ?? 0);
  expect(await rank("stars-week", ann)).toEqual({ rank: null, value: null });
  expect(await rank("stars-all", bob)).toEqual({ rank: 2, value: all?.value });
});

it("ranks today's puzzle by time, also when it was solved before", async () => {
  const ann = await player("Ann");
  const bob = await player("Bob");
  await post(
    "/api/progress/import",
    {
      solves: {
        [daily.id]: {
          submission: solutionOf(daily),
          at: NOW,
          ms: 1,
          hinted: false,
        },
      },
    },
    bob,
  );
  expect(await board("daily")).toEqual([]);
  await patch("/api/me", { avatar: "fox-1" }, ann);
  await patch("/api/me", { avatar: "owl-2" }, bob);
  for (const [cookie, ms] of [
    [ann, 9000],
    [bob, 4000],
  ] as const) {
    vi.setSystemTime(NOW);
    const id = await startPlay(cookie, daily.id);
    vi.setSystemTime(NOW + ms);
    await submit(cookie, id, solutionOf(daily));
  }
  // Nothing but these four fields.
  expect(await board("daily")).toEqual([
    { rank: 1, nickname: "Bob", avatar: "owl-2", value: 4000 },
    { rank: 2, nickname: "Ann", avatar: "fox-1", value: 9000 },
  ]);
  vi.setSystemTime(NOW + DAY);
  expect(await board("daily")).toEqual([]);
});

it("ranks the stars of one type on its own board", async () => {
  const kept = new Map<string, Response>();
  vi.stubGlobal("caches", {
    default: {
      match: async (key: Request) => kept.get(key.url)?.clone(),
      put: async (key: Request, res: Response) => void kept.set(key.url, res),
    },
  });
  const other = others.find((l) => l.type !== a.type);
  if (!other) throw new Error("no other type");
  const ann = await player("Ann");
  const bob = await player("Bob");
  const cat = await player("Cat");
  await patch("/api/me", { hidden: true }, cat);
  vi.setSystemTime(NOW - 7 * DAY); // last week
  await play(ann, a);
  vi.setSystemTime(NOW);
  await play(bob, other);
  vi.setSystemTime(NOW + 1000);
  await play(cat, other);
  const mine = `?type=${a.type}`;
  const theirs = `?type=${other.type}`;
  expect(await names("stars-all")).toHaveLength(3);
  expect(await names(`stars-all${mine}`)).toEqual(["Ann"]);
  expect(await names(`stars-week${mine}`)).toEqual([]);
  expect(await names(`stars-all${theirs}`)).toEqual(["Bob", ""]);
  expect(await names(`stars-week${theirs}`)).toEqual(["Bob", ""]);
  const own = async (query: string, cookie: string) =>
    (await get(`/api/boards/stars-all/me${query}`, cookie)).json();
  expect(await own(mine, ann)).toMatchObject({ rank: 1 });
  expect(await own(theirs, ann)).toEqual({ rank: null, value: null });
  // The daily puzzle is one for everyone: no board of it per type.
  for (const path of [
    "stars-all?type=nope",
    "stars-all?type=constructor",
    "stars-all?type=",
    `daily${mine}`,
    `iq${mine}`,
  ]) {
    expect((await get(`/api/boards/${path}`)).status).toBe(404);
  }
});

it("keeps an anonymous player's rank, and says nothing else of them", async () => {
  const ann = await player("Ann");
  const bob = await player("Bobby");
  const cat = await player("Cat");
  const door = levelOf(doorId(1));
  // One after the other, each slower: the same order on every board.
  for (const [i, [cookie, avatar]] of (
    [
      [ann, "fox-1"],
      [bob, "owl-2"],
      [cat, "bat-3"],
    ] as const
  ).entries()) {
    await patch("/api/me", { avatar }, cookie);
    vi.setSystemTime(NOW + i * 60_000);
    const id = await startPlay(cookie, daily.id);
    vi.setSystemTime(NOW + i * 60_000 + (i + 1) * 4000);
    await submit(cookie, id, solutionOf(daily));
    if (!door) throw new Error("no door 1");
    await play(cookie, { ...door, id: doorId(1) });
    await finishedIq(cookie, NOW, 60 - 10 * i);
  }
  const id = await idOf(bob);
  const boards = ["stars-week", "stars-all", "daily", "iq", "doors"];
  const text = async (name: string) =>
    (await get(`/api/boards/${name}`)).text();
  for (const name of boards) {
    expect(await text(name)).toMatch(/Bobby.*owl-2/);
  }
  await patch("/api/me", { hidden: true }, bob);
  for (const name of boards) {
    const raw = await text(name);
    for (const secret of ["Bobby", "owl-2", id]) {
      expect(raw).not.toContain(secret);
    }
    expect(await board(name)).toMatchObject([
      { rank: 1, nickname: "Ann", avatar: "fox-1" },
      { rank: 2, nickname: "", avatar: "" },
      { rank: 3, nickname: "Cat", avatar: "bat-3" },
    ]);
    expect(await rank(name, bob)).toEqual({
      rank: 2,
      value: (await board(name))[1]?.value,
    });
  }
  expect(await (await get("/api/stats")).json()).toEqual({ players: 3 });
});

it("ranks IQ by each player's average, the one their own page shows", async () => {
  const ann = await player("Ann");
  const bob = await player("Bob");
  const cat = await player("Cat");
  const dan = await player("Dan");
  // Alone 60, 60 and 61 %, but their mean is 60.73. The fourth last
  // would lift it, and is not the first one stored.
  await finishedIq(ann, NOW - 7 * DAY, 60.4);
  await finishedIq(ann, NOW - 21 * DAY, 100);
  await finishedIq(ann, NOW, 61.4);
  await finishedIq(ann, NOW - 14 * DAY, 60.4);
  // The mean is 67.6 with the first day that counts.
  await finishedIq(bob, Date.parse(boardFrom(utcDay(NOW))), 75.2);
  await finishedIq(bob, NOW, 60);
  // The same score as Ann, but earlier.
  await finishedIq(dan, NOW - DAY, 61);
  // An open test is no result yet.
  await post("/api/iq", {}, cat);

  const scores = async () =>
    (await board("iq")).map((e) => [e.nickname, e.value]);
  const own = async (cookie: string) => {
    const res = await get("/api/iq", cookie);
    return ((await res.json()) as { average: { score: number } }).average.score;
  };
  expect(await scores()).toEqual([
    ["Bob", 68],
    ["Dan", 61],
    ["Ann", 61],
  ]);
  expect([await own(bob), await own(ann)]).toEqual([68, 61]);
  expect(await rank("iq", ann)).toEqual({ rank: 3, value: 61 });
  expect(await rank("iq", cat)).toEqual({ rank: null, value: null });

  vi.setSystemTime(NOW + 7 * DAY);
  expect(await scores()).toEqual([
    ["Dan", 61],
    ["Ann", 61],
    ["Bob", 60],
  ]);
  expect(await own(bob)).toBe(60);
});

it("ranks opened doors, an equal number by who got there first", async () => {
  const ann = await player("Ann");
  const bob = await player("Bob");
  const cat = await player("Cat");
  const dan = await player("Dan");
  // Dan has solved the most, but opened no door.
  for (const l of [a, b, c]) await play(dan, l);
  // Ann starts before Bob, and gets to 2 after him.
  for (const [i, [cookie, n]] of (
    [
      [ann, 1],
      [bob, 1],
      [bob, 2],
      [ann, 2],
      [cat, 1],
      [cat, 2],
      [cat, 3],
    ] as const
  ).entries()) {
    vi.setSystemTime(NOW + i * 60_000);
    const level = levelOf(doorId(n));
    if (!level) throw new Error(`no door ${n}`);
    await play(cookie, { ...level, id: doorId(n) });
  }
  expect((await board("doors")).map((e) => [e.nickname, e.value])).toEqual([
    ["Cat", 3],
    ["Bob", 2],
    ["Ann", 2],
  ]);
  expect(await rank("doors", ann)).toEqual({ rank: 3, value: 2 });
  expect(await rank("doors", dan)).toEqual({ rank: null, value: null });
});

it("shares one answer for 30 s, but never a player's own rank", async () => {
  const kept = new Map<string, Response>();
  vi.stubGlobal("caches", {
    default: {
      match: async (key: Request) => kept.get(key.url)?.clone(),
      put: async (key: Request, res: Response) => void kept.set(key.url, res),
    },
  });
  const ann = await player("Ann");
  const res = await get("/api/boards/stars-all");
  expect(res.headers.get("Cache-Control")).toBe("public, max-age=30");
  await play(ann, a);
  expect(await names("stars-all?again")).toEqual([]);
  const own = await get("/api/boards/stars-all/me", ann);
  expect(own.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await own.json()).toMatchObject({ rank: 1 });
  expect(kept.size).toBe(1);
});

it("gives 50 a page, and the last one for a page past it", async () => {
  await testEnv.DB.batch(
    Array.from({ length: 101 }, (_, i) => [
      testEnv.DB.prepare(
        "INSERT INTO players (id, nickname, created_at) VALUES (?, ?, 0)",
      ).bind(`p${i}`, `P${i + 1}`),
      testEnv.DB.prepare(
        "INSERT INTO daily_times (day, player_id, duration_ms) VALUES (?, ?, ?)",
      ).bind(utcDay(NOW), `p${i}`, 1000 + i),
    ]).flat(),
  );
  for (const [query, first, count] of [
    ["", 1, 50],
    ["?page=2", 51, 50],
    ["?page=3", 101, 1],
    ["?page=9999", 101, 1],
    ["?page=0", 1, 50],
    ["?page=x", 1, 50],
  ] as const) {
    const res = await get(`/api/boards/daily${query}`);
    const { entries, total } = (await res.json()) as {
      entries: Entry[];
      total: number;
    };
    expect(total).toBe(101);
    expect(entries).toHaveLength(count);
    expect(entries[0]).toMatchObject({ rank: first, nickname: `P${first}` });
  }
});

it("counts who played and who lost a type's levels, each once", async () => {
  const [one, two] = others.filter((l) => l.type === a.type);
  const other = others.find((l) => l.type !== a.type);
  if (!one || !two || !other) throw new Error("no levels");
  const ann = await player("Ann");
  const bob = await player("Bob");
  await play(ann, one);
  await startPlay(ann, one.id); // again
  await play(ann, two);
  await startPlay(bob, two.id); // not solved
  await play(bob, other);
  const lost = await startPlay(ann, one.id);
  for (const bad of [null, "x"]) await submit(ann, lost, bad);
  await play(ann, one); // it stays lost
  await submit(bob, await startPlay(bob, other.id), null);
  const res = await get(`/api/type-stats?type=${a.type}`);
  expect(await res.json()).toEqual({
    played: [
      { id: two.id, players: 2 },
      { id: one.id, players: 1 },
    ],
    failed: [{ id: one.id, players: 1 }],
  });
  // Out of time is a fail too.
  const timed = allLevels.find((l) => l.timeLimit);
  if (!timed) throw new Error("no timed level");
  const late = await startPlay(bob, timed.id);
  vi.setSystemTime(NOW + (timed.timeLimit ?? 0) * 1000 + 10_000);
  await submit(bob, late, solutionOf(timed));
  const stats = await get(`/api/type-stats?type=${timed.type}`);
  expect(await stats.json()).toMatchObject({
    failed: expect.arrayContaining([{ id: timed.id, players: 1 }]),
  });
  for (const query of ["", "?type=nope", "?type=constructor"]) {
    expect((await get(`/api/type-stats${query}`)).status).toBe(404);
  }
});

it("knows only its own boards", async () => {
  const ann = await player("Ann");
  for (const name of ["nope", "constructor"]) {
    expect((await get(`/api/boards/${name}`)).status).toBe(404);
    expect((await get(`/api/boards/${name}/me`, ann)).status).toBe(404);
  }
});
