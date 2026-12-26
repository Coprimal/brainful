import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, utcDay } from "../../src/core/day.ts";
import { puzzleOfDay, trio } from "../../src/core/economy/daily.ts";
import { SOLVE_STARS, STREAK_STARS } from "../../src/core/economy/rules.ts";
import { clientKey } from "../../src/worker/api.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  call,
  del,
  get,
  giveStars,
  idOf,
  JSON_HEADERS,
  patch,
  play,
  post,
  progress,
  put,
  signIn,
  solutionOf,
  startPlay,
  submit,
  withEnv,
} from "./helpers.ts";

const NOW = Date.UTC(2027, 0, 6, 12);
const TODAY = utcDay(NOW);
const setNow = (ms: number) => vi.setSystemTime(ms);

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: NOW }));
afterEach(() => vi.useRealTimers());

const daily = puzzleOfDay(allLevels, TODAY);
const three = trio(allLevels, TODAY);
if (!daily || three.length < 3) throw new Error("no daily picks");
/** Neither today's puzzle nor one of its trio. */
const plain = allLevels.filter((l) => l !== daily && !three.includes(l));
const [level] = plain.filter((l) => !l.timeLimit);
const [timed] = plain.filter((l) => l.timeLimit);
if (!level || !timed?.timeLimit) throw new Error("no levels");
const NOTHING = { base: 0, noHint: 0, daily: 0, trio: 0, streak: 0 };

describe("attempts", () => {
  it("earns once per level, and keeps the first solve's submission", async () => {
    const cookie = await signIn("Once");
    const id = await startPlay(cookie, level.id);
    setNow(NOW + 5000);
    const base = SOLVE_STARS[level.difficulty];
    expect(await submit(cookie, id, solutionOf(level))).toEqual({
      ok: true,
      earned: { ...NOTHING, base, noHint: 1 },
      durationMs: 5000,
    });
    expect(await play(cookie, level)).toMatchObject({
      ok: true,
      earned: NOTHING,
    });
    const now = await progress(cookie);
    expect(now).toMatchObject({
      me: { id: await idOf(cookie), hidden: false },
      balance: base + 1,
      daySolves: { [TODAY]: [level.id] },
      hearts: [],
      theme: null,
      shares: 0,
    });
    expect(now.solves).toEqual({
      [level.id]: {
        at: NOW + 5000,
        ms: 5000,
        hinted: false,
        submission: solutionOf(level),
      },
    });
  });

  it("refuses a wrong solution and leaves the play open", async () => {
    const cookie = await signIn("Wrong");
    const id = await startPlay(cookie, level.id);
    for (const bad of [null, {}, [], "x", { taps: [] }]) {
      expect(await submit(cookie, id, bad)).toEqual({
        ok: false,
        reason: "wrong",
      });
    }
    expect((await progress(cookie)).balance).toBe(0);
    expect((await submit(cookie, id, solutionOf(level))).ok).toBe(true);
  });

  it("takes a play only from its player, once, and not after a restart", async () => {
    const cookie = await signIn("Mine");
    const other = await signIn("Other");
    const old = await startPlay(cookie, level.id);
    const id = await startPlay(cookie, level.id);
    const sent = async (who: string, attempt: string) =>
      (
        await post(
          `/api/attempts/${attempt}/submit`,
          { submission: solutionOf(level) },
          who,
        )
      ).status;
    expect(await sent(other, id)).toBe(404);
    expect(await sent(cookie, old)).toBe(404);
    expect(await sent(cookie, id)).toBe(200);
    expect(await sent(cookie, id)).toBe(404);
  });

  it("refuses a solve after the time limit; a restart gets it all again", async () => {
    const cookie = await signIn("Late");
    const limit = (timed.timeLimit ?? 0) * 1000;
    const id = await startPlay(cookie, timed.id);
    setNow(NOW + limit + 10_000);
    expect(await submit(cookie, id, solutionOf(timed))).toEqual({
      ok: false,
      reason: "time-up",
    });
    const again = await startPlay(cookie, timed.id);
    setNow(NOW + limit + 10_000 + limit);
    expect((await submit(cookie, again, solutionOf(timed))).ok).toBe(true);
  });

  it("leaves out the time the guide was open, for the limit and the solve", async () => {
    const cookie = await signIn("Reader");
    const limit = (timed.timeLimit ?? 0) * 1000;
    const id = await startPlay(cookie, timed.id);
    setNow(NOW + 5000 + 2 * limit);
    const guide = { guideMs: 2 * limit };
    expect(await submit(cookie, id, solutionOf(timed), guide)).toMatchObject({
      ok: true,
      durationMs: 5000,
    });
  });

  it("refuses an unknown level, a bad day and a caller without a session", async () => {
    const cookie = await signIn("Bad");
    const start = async (body: unknown, who = cookie) =>
      (await post("/api/attempts", body, who)).status;
    expect(await start({ levelId: "zz-999" })).toBe(404);
    expect(await start({ levelId: 1 })).toBe(400);
    expect(await start({ levelId: level.id, dailyDay: "2027-02-31" })).toBe(
      400,
    );
    expect(await start({ levelId: level.id }, "")).toBe(401);
  });
});

describe("daily, trio and streak", () => {
  it("doubles today's puzzle and keeps the day's first time", async () => {
    const cookie = await signIn("Daily");
    const first = await startPlay(cookie, daily.id);
    setNow(NOW + 9000);
    const solved = await submit(cookie, first, solutionOf(daily));
    const stars = SOLVE_STARS[daily.difficulty] + 1;
    expect(solved.earned).toMatchObject({ noHint: 1, daily: stars });
    await play(cookie, daily); // faster, but not the first
    const { results } = await testEnv.DB.prepare(
      "SELECT day, duration_ms FROM daily_times WHERE player_id = ?",
    )
      .bind(await idOf(cookie))
      .all();
    expect(results).toEqual([{ day: TODAY, duration_ms: 9000 }]);
  });

  it("pays the trio once, practice included", async () => {
    const cookie = await signIn("Trio");
    setNow(NOW - 86_400_000);
    for (const l of three) await play(cookie, l);
    setNow(NOW);
    const earned = [];
    for (const l of [...three, ...three]) {
      earned.push((await play(cookie, l)).earned);
    }
    expect(earned).toEqual(
      [0, 0, 3, 0, 0, 0].map((n) => ({ ...NOTHING, trio: n })),
    );
  });

  it("pays each streak goal once", async () => {
    const cookie = await signIn("Streak");
    const paid = [];
    for (let d = 0; d < 9; d++) {
      setNow(NOW + d * 86_400_000);
      const { earned } = await play(cookie, level);
      paid.push((earned as { streak: number }).streak);
    }
    expect(paid).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((days) => STREAK_STARS[days] ?? 0),
    );
  });

  it("doubles a past puzzle only for a player who owns the archive", async () => {
    let dailyDay = "";
    for (let d = 1; !dailyDay; d++) {
      const day = addDays(TODAY, -d);
      if (puzzleOfDay(allLevels, day)?.id !== daily.id) dailyDay = day;
    }
    const past = puzzleOfDay(allLevels, dailyDay);
    if (!past) throw new Error("no past puzzle");
    const without = await signIn("No archive");
    expect((await play(without, past, { dailyDay })).earned).toMatchObject({
      daily: 0,
    });
    const owner = await signIn("Archive");
    await giveStars(owner, 10);
    await post("/api/shop", { item: "archive" }, owner);
    expect((await play(owner, past, { dailyDay })).earned).toMatchObject({
      daily: SOLVE_STARS[past.difficulty] + 1,
    });
  });
});

describe("profile and favorites", () => {
  it("changes the nickname, the visibility and an owned theme", async () => {
    const cookie = await signIn("Profile");
    const me = async () => (await get("/api/me", cookie)).json();
    const set = async (body: unknown) =>
      (await patch("/api/me", body, cookie)).status;
    expect(await set({ nickname: " Ann ", hidden: true })).toBe(200);
    expect(await me()).toMatchObject({ nickname: "Ann", hidden: true });
    expect(await set({ hidden: false })).toBe(200);
    expect(await me()).toMatchObject({ nickname: "Ann", hidden: false });

    expect(await set({ theme: "mint", nickname: "Eve" })).toBe(403);
    expect(await me()).toMatchObject({ nickname: "Ann", theme: null });
    await giveStars(cookie, 8);
    await post("/api/shop", { item: "theme:mint" }, cookie);
    expect(await me()).toMatchObject({ theme: "mint" });
    expect(await set({ theme: null })).toBe(200);
    expect(await me()).toMatchObject({ theme: null });
    expect(await set({ theme: "mint" })).toBe(200);
    expect(await me()).toMatchObject({ theme: "mint" });

    for (const bad of [
      { nickname: "" },
      { nickname: "a\u202eb" },
      { theme: "gold" },
      { id: "x" },
      null,
    ]) {
      expect(await set(bad)).toBe(400);
    }
  });

  it("adds and removes hearts, and counts shares", async () => {
    const cookie = await signIn("Hearts");
    const heart = `/api/favorites/${level.id}`;
    await put(heart, {}, cookie);
    await put(heart, {}, cookie);
    await post("/api/share", {}, cookie);
    expect(await progress(cookie)).toMatchObject({
      hearts: [level.id],
      shares: 1,
    });
    await del(heart, {}, cookie);
    expect((await progress(cookie)).hearts).toEqual([]);
    expect((await put("/api/favorites/zz-999", {}, cookie)).status).toBe(404);
  });
});

describe("play routes", () => {
  it("need a session and the right method", async () => {
    for (const path of ["/api/progress", "/api/boards/daily/me"]) {
      expect((await get(path)).status).toBe(401);
    }
    const res = await get("/api/attempts");
    expect([res.status, res.headers.get("Allow")]).toEqual([405, "POST"]);
    expect((await post("/api/attempts/a/b/submit")).status).toBe(404);
  });

  it("stop at the rate limit, counted per address", async () => {
    const keys: string[] = [];
    const API_CALLS = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: false };
      },
    };
    const env = withEnv({ API_CALLS });
    const headers = { ...JSON_HEADERS, "CF-Connecting-IP": "192.0.2.1" };
    const res = await call("/api/progress", { headers }, env);
    expect([res.status, keys]).toEqual([429, ["192.0.2.1"]]);
    expect((await call("/api/health", {}, env)).status).toBe(200);

    const key = (ip: string) =>
      clientKey(
        new Request("http://localhost", {
          headers: { "CF-Connecting-IP": ip },
        }) as Request,
      );
    // One IPv6 user has a whole /64.
    expect(key("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
    expect(key("2001:db8:1:2::9")).toBe("2001:db8:1:2");
    expect(key("2001:db8::9")).toBe("2001:db8:0:0");
  });
});
