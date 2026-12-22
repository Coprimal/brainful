import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allLevels } from "../../src/worker/levels.ts";
import {
  giveStars,
  play,
  post,
  progress,
  signIn,
  solutionOf,
  startPlay,
  submit,
} from "./helpers.ts";

const NOW = Date.UTC(2027, 0, 6, 12);
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: NOW }));
afterEach(() => vi.useRealTimers());

const level = allLevels.find((l) => !l.timeLimit);
const timed = allLevels.find((l) => l.timeLimit);
if (!level || !timed?.timeLimit) throw new Error("no levels");
const limit = timed.timeLimit * 1000;

const spend = async (cookie: string, path: string, body: unknown = {}) =>
  (await post(path, body, cookie)).json();
const NO_STARS = { ok: false, reason: "stars" };

describe("hints", () => {
  it("cost one star each, once per hint, and end the no-hint bonus", async () => {
    const cookie = await signIn("Hint");
    const take = (n: number) =>
      spend(cookie, "/api/hints", { levelId: level.id, n });
    expect(await take(1)).toEqual(NO_STARS);
    await giveStars(cookie, 2);
    for (const n of [1, 1, 2, 2, 1])
      expect(await take(n)).toEqual({ ok: true });
    expect((await progress(cookie)).balance).toBe(0);
    expect(await take(3)).toEqual(NO_STARS);
    expect((await play(cookie, level)).earned).toMatchObject({ noHint: 0 });
    expect((await progress(cookie)).solves[level.id]?.hinted).toBe(true);
  });

  it("need a known level and a number from 1", async () => {
    const cookie = await signIn("Bad hint");
    for (const [body, status] of [
      [{ levelId: "zz-999", n: 1 }, 404],
      [{ levelId: level.id, n: 0 }, 400],
      [{ levelId: level.id, n: 1.5 }, 400],
      [{ levelId: level.id }, 400],
    ] as const) {
      expect((await post("/api/hints", body, cookie)).status).toBe(status);
    }
  });
});

describe("shop", () => {
  it("never spends more than the balance, two tabs at once included", async () => {
    const cookie = await signIn("Tabs");
    await giveStars(cookie, 10);
    const results = await Promise.all(
      ["archive", "theme:mint", "theme:peach", "freeze"].map((item) =>
        spend(cookie, "/api/shop", { item, n: 1 }),
      ),
    );
    const { balance, ledger } = await progress(cookie);
    expect(balance).toBeGreaterThanOrEqual(0);
    expect(results.filter((r) => (r as { ok: boolean }).ok)).toHaveLength(
      ledger.length - 1,
    );
  });

  it("sells the archive and a theme once, and at most two freezes", async () => {
    const cookie = await signIn("Shop");
    await giveStars(cookie, 100);
    const buy = (item: string, n?: number) =>
      spend(cookie, "/api/shop", { item, n });
    for (const item of ["archive", "archive", "theme:mint", "theme:mint"]) {
      expect(await buy(item)).toEqual({ ok: true });
    }
    expect(await progress(cookie)).toMatchObject({
      balance: 82,
      theme: "mint",
    });
    // The same freeze asked for again is not another one.
    for (const [n, balance] of [
      [1, 77],
      [1, 77],
      [2, 72],
      [2, 72],
    ]) {
      expect(await buy("freeze", n)).toEqual({ ok: true });
      expect((await progress(cookie)).balance).toBe(balance);
    }
    for (const n of [undefined, 0, 3]) {
      const res = await post("/api/shop", { item: "freeze", n }, cookie);
      expect(res.status).toBe(400);
    }
    const res = await post("/api/shop", { item: "theme:gold" }, cookie);
    expect(res.status).toBe(400);
  });

  it("charges the same freeze once across UTC midnight", async () => {
    // Solved on the 6th with one freeze held, the 7th missed: midnight uses up
    // the older freeze, so the count before it is not the one after it.
    const before = Date.UTC(2027, 0, 7, 23, 59);
    const after = Date.UTC(2027, 0, 8, 0, 1);
    for (const [name, times] of [
      ["Before and after", [before, after, after]],
      ["Twice after", [after, after]],
    ] as const) {
      vi.setSystemTime(NOW);
      const cookie = await signIn(name);
      await giveStars(cookie, 100);
      await play(cookie, level);
      const buy = (n: number, day: string) =>
        spend(cookie, "/api/shop", { item: "freeze", n, day });
      expect(await buy(1, "2027-01-06")).toEqual({ ok: true });
      const { balance } = await progress(cookie);
      for (const at of times) {
        vi.setSystemTime(at);
        expect(await buy(2, "2027-01-07")).toEqual({ ok: true });
        expect((await progress(cookie)).balance, name).toBe(balance - 5);
      }
      // Another one, bought on the new day, is paid for.
      expect(await buy(2, "2027-01-08")).toEqual({ ok: true });
      expect((await progress(cookie)).balance, name).toBe(balance - 10);
    }
  });

  it("does not show a theme that was not paid for", async () => {
    const cookie = await signIn("Poor");
    expect(await spend(cookie, "/api/shop", { item: "theme:mint" })).toEqual(
      NO_STARS,
    );
    expect((await progress(cookie)).theme).toBeNull();
  });
});

describe("extra time", () => {
  it("moves the deadline 30 s on, from now when it has passed", async () => {
    const cookie = await signIn("Time");
    await giveStars(cookie, 2);
    const id = await startPlay(cookie, timed.id);
    const more = () => spend(cookie, `/api/attempts/${id}/extend`);
    expect(await more()).toEqual({ ok: true }); // to limit + 30 s
    vi.setSystemTime(NOW + limit + 100_000);
    expect(await more()).toEqual({ ok: true }); // to 30 s from now
    expect(await more()).toEqual(NO_STARS);
    vi.setSystemTime(NOW + limit + 129_000);
    expect(await submit(cookie, id, solutionOf(timed))).toMatchObject({
      ok: true,
      durationMs: limit + 129_000,
    });
  });

  it("is only for an open play of a timed level", async () => {
    const cookie = await signIn("No time");
    await giveStars(cookie, 5);
    const id = await startPlay(cookie, level.id);
    for (const attempt of [id, "unknown"]) {
      const res = await post(`/api/attempts/${attempt}/extend`, {}, cookie);
      expect(res.status).toBe(404);
    }
    expect((await progress(cookie)).balance).toBe(5);
  });
});
