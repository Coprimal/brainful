import { env as testEnv } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { addDays, utcDay } from "../../src/core/day.ts";
import type { Level } from "../../src/core/level.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  board,
  call,
  cookieOf,
  get,
  JSON_HEADERS,
  post,
  signIn,
  withEnv,
} from "./helpers.ts";

const ADMIN_PASSWORD = "test-only-password";
const site = withEnv({
  DEV_LOGIN: "1",
  ADMIN_PASSWORD,
  ADMIN_LOGINS: { limit: async () => ({ success: true }) },
});
const IP = "203.0.113.77";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const medium = allLevels.find((l) => l.difficulty === "medium") as Level;
const TODAY = utcDay(Date.now());
let admin = "";

beforeEach(async () => {
  await testEnv.DB.batch([
    testEnv.DB.prepare("DELETE FROM visit_counts"),
    testEnv.DB.prepare("DELETE FROM play_counts"),
    testEnv.DB.prepare("DELETE FROM level_counts"),
    testEnv.DB.prepare("DELETE FROM level_votes"),
  ]);
  const login = { password: ADMIN_PASSWORD };
  const res = await post("/api/admin/login", login, "", site);
  admin = cookieOf(res, "bf_admin") ?? "";
});

/** Posts a report as a browser would; its status. */
const report = async (
  path: string,
  body: object,
  { agent = IPHONE, cookie = "", country = "VN" } = {},
) => {
  const headers = {
    ...JSON_HEADERS,
    Cookie: cookie,
    "User-Agent": agent,
    "CF-Connecting-IP": IP,
  };
  const init = { method: "POST", headers, body: JSON.stringify(body) };
  return (await call(path, { ...init, cf: { country } } as RequestInit, site))
    .status;
};
const visit = (referrer = "", signedIn = false, by = {}) =>
  report("/api/visits", { referrer, signedIn }, by);
const played = (more: object = {}, by = {}) =>
  report(
    "/api/plays",
    { type: board.type, seconds: 10, started: true, solved: false, ...more },
    by,
  );

const answer = (vote: string, by = {}, levelId = medium.id) =>
  report("/api/votes", { levelId, vote, solved: true }, by);

const setCount = (day: string, name: string, value: string, n: number) =>
  testEnv.DB.prepare("INSERT INTO visit_counts VALUES (?, ?, ?, ?)").bind(
    day,
    name,
    value,
    n,
  );

type Totals = {
  counts: { name: string; value: string; n: number }[];
  [key: string]: unknown;
};
const totals = async () => {
  const res = await get("/api/admin/visits", admin, site);
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  return (await res.json()) as Totals;
};
const referrers = async () =>
  Object.fromEntries(
    (await totals()).counts
      .filter(({ name }) => name === "referrer")
      .map(({ value, n }) => [value, n]),
  );
/** Every row of the three tables. */
const stored = async () =>
  (
    await testEnv.DB.batch<Record<string, unknown>>([
      testEnv.DB.prepare("SELECT * FROM visit_counts"),
      testEnv.DB.prepare("SELECT * FROM play_counts"),
      testEnv.DB.prepare("SELECT * FROM level_counts"),
    ])
  ).flatMap((r) => r.results);

it("adds visits and plays to the totals, and stores nobody", async () => {
  expect(await visit("www.Example.com")).toBe(200);
  expect(await visit("example.com", true, { agent: EDGE })).toBe(200);
  expect(await visit("", false, { country: "T1" })).toBe(200);
  expect(await played()).toBe(200);
  expect(await played({ started: false, solved: true, seconds: 5 })).toBe(200);
  expect(await totals()).toEqual({
    today: TODAY,
    days: [{ day: TODAY, n: 3 }],
    counts: [
      { name: "browser", value: "safari", n: 2 },
      { name: "country", value: "VN", n: 2 },
      { name: "device", value: "phone", n: 2 },
      { name: "player", value: "guest", n: 2 },
      { name: "referrer", value: "example.com", n: 2 },
      { name: "browser", value: "edge", n: 1 },
      { name: "country", value: "other", n: 1 },
      { name: "device", value: "computer", n: 1 },
      { name: "player", value: "member", n: 1 },
      { name: "referrer", value: "direct", n: 1 },
    ],
    plays: [{ type: board.type, starts: 1, solves: 1, seconds: 15 }],
    full: [],
    levels: [],
    reserve: [],
  });
  const rows = JSON.stringify(await stored());
  for (const text of [IP, "Mozilla", "18_0", "130.0"]) {
    expect(rows).not.toContain(text);
  }
});

it("keeps junk out of the totals", async () => {
  expect(await played({ type: "toString" })).toBe(400);
  expect(await played({ seconds: -1 })).toBe(400);
  expect(await visit(null as unknown as string)).toBe(400);
  expect(await visit("", false, { agent: "Googlebot/2.1" })).toBe(200);
  expect(await stored()).toEqual([]);

  expect(await played({ seconds: 1e9 })).toBe(200);
  expect((await totals()).plays).toMatchObject([{ seconds: 1800 }]);

  const hosts = ["10.0.0.1", "[::1]", "intranet", "nas.local", "<b>.com"];
  for (const host of [...hosts, `${"a".repeat(100)}.com`]) await visit(host);
  expect(await referrers()).toEqual({ other: 6 });
});

it("names at most 50 domains a day", async () => {
  await testEnv.DB.batch(
    Array.from({ length: 49 }, (_, i) =>
      setCount(TODAY, "referrer", `site${i}.com`, 1),
    ),
  );
  for (const host of ["last.com", "late.com", "last.com", ""]) {
    await visit(host);
  }
  const named = await referrers();
  expect(named).toMatchObject({ "last.com": 2, other: 1, direct: 1 });
  expect(Object.keys(named)).toHaveLength(52);
});

it("counts nothing once the day's writes are spent", async () => {
  await setCount(TODAY, "writes", "", 39_999).run();
  // The first one pays, but is over the budget already.
  for (let i = 0; i < 2; i++) {
    expect(await visit("example.com")).toBe(200);
    expect(await played()).toBe(200);
  }
  expect(await stored()).toEqual([
    { day: TODAY, name: "writes", value: "", n: 40_005 },
  ]);
  expect(await totals()).toMatchObject({ days: [], full: [TODAY] });
});

it("shows 30 days and deletes what is older than 13 months", async () => {
  const at = (days: number) => addDays(TODAY, -days);
  await testEnv.DB.batch([
    ...[29, 30, 396, 397].map((n) => setCount(at(n), "player", "guest", 1)),
    testEnv.DB.prepare("INSERT INTO play_counts VALUES (?, 'x', 1, 1, 1)").bind(
      at(397),
    ),
  ]);
  await visit();
  const { days, plays } = await totals();
  expect(days).toEqual([
    { day: at(29), n: 1 },
    { day: TODAY, n: 1 },
  ]);
  expect(plays).toEqual([]);
  const left = (await stored()).map((row) => row.day);
  expect(left).toContain(at(396));
  expect(left).not.toContain(at(397));
});

it("leaves the admin out, who alone reads the totals", async () => {
  expect(await visit("example.com", true, { cookie: admin })).toBe(200);
  expect(await played({ levelId: board.id }, { cookie: admin })).toBe(200);
  expect(await answer("about-right", { cookie: admin })).toBe(200);
  expect(await stored()).toEqual([]);
  for (const cookie of ["", await signIn("Player"), "bf_admin=1.a"]) {
    const res = await get("/api/admin/visits", cookie, site);
    expect([res.status, await res.json()]).toEqual([
      403,
      { error: "forbidden" },
    ]);
  }
});

it("adds up a level's plays, and takes no other level's name for it", async () => {
  const { id, type, no, difficulty } = board;
  await played({ levelId: id });
  await played({ levelId: id, started: false, solved: true });
  await played({ levelId: id, started: false }); // only more time
  await played({ levelId: "no-such-level" });
  await played({ levelId: allLevels.find((l) => l.type !== type)?.id });
  const { levels, plays } = await totals();
  expect(levels).toMatchObject([
    { id, type, no, difficulty, starts: 1, solves: 1, mismatch: null },
  ]);
  expect(plays).toMatchObject([{ type, starts: 3, solves: 1 }]);
});

it("takes 40 reports a day for a level", async () => {
  const both = { levelId: board.id, solved: true };
  const counts = async () => (await totals()).levels;
  for (let i = 0; i < 41; i++) expect(await played(both)).toBe(200);
  expect(await counts()).toMatchObject([{ starts: 40, solves: 40 }]);

  await testEnv.DB.prepare("UPDATE level_counts SET day = ?")
    .bind(addDays(TODAY, -1))
    .run();
  // A new day, which has a count of its own.
  for (let i = 0; i < 41; i++) await played(both);
  expect(await counts()).toMatchObject([{ starts: 80, solves: 80 }]);
});

it("proposes a level once 20 were asked and half of them disagree", async () => {
  const add = (hard: number, right: number) =>
    testEnv.DB.prepare(
      `INSERT OR REPLACE INTO level_counts
         (level_id, difficulty, about_right, too_hard) VALUES (?, 'medium', ?, ?)`,
    )
      .bind(medium.id, right, hard)
      .run();
  // The button's votes are shown, but prove nothing.
  await report("/api/votes", { levelId: medium.id, vote: "too-hard" });
  for (const [hard, right, found] of [
    [10, 9, null],
    [9, 11, null],
    [10, 10, "too-hard"],
  ] as const) {
    await add(hard, right);
    expect((await totals()).levels).toMatchObject([
      { id: medium.id, tooHard: hard, saidHard: 1, mismatch: found },
    ]);
  }
});
