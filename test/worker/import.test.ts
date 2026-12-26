import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, utcDay } from "../../src/core/day.ts";
import { doorId } from "../../src/core/doors.ts";
import { trio } from "../../src/core/economy/daily.ts";
import {
  freezeSpend,
  hintSpend,
  themeSpend,
} from "../../src/core/economy/ledger.ts";
import { SOLVE_STARS, STREAK_STARS } from "../../src/core/economy/rules.ts";
import type { Level } from "../../src/core/level.ts";
import { levelOf } from "../../src/worker/doors.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  giveStars,
  idOf,
  play,
  post,
  progress,
  signIn,
  solutionOf,
} from "./helpers.ts";

const NOW = Date.UTC(2027, 0, 6, 12);
const TODAY = utcDay(NOW);
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: NOW }));
afterEach(() => vi.useRealTimers());

const [a, b, c] = allLevels;
if (!a || !b || !c) throw new Error("no levels");

const solve = (level: Level, over: Record<string, unknown> = {}) => ({
  submission: solutionOf(level),
  at: NOW - 1000,
  ms: 1234,
  hinted: false,
  ...over,
});
const send = async (cookie: string, body: unknown) =>
  (await post("/api/progress/import", body, cookie)).json();
const stars = (...levels: Level[]) =>
  levels.reduce((n, l) => n + SOLVE_STARS[l.difficulty] + 1, 0);

const isImported = async (cookie: string, id: string) =>
  (await testEnv.DB.prepare(
    "SELECT imported FROM ledger WHERE player_id = ? AND id = ?",
  )
    .bind(await idOf(cookie), id)
    .first("imported")) === 1;

const behind = (n: number) => {
  const level = levelOf(doorId(n));
  if (!level) throw new Error(`no door ${n}`);
  return level;
};
const doors = (...ns: number[]) =>
  Object.fromEntries(ns.map((n) => [doorId(n), solve(behind(n))]));

describe("import", () => {
  it("takes the solves that check out and refuses the rest", async () => {
    const cookie = await signIn("Forged");
    const body = {
      solves: {
        [a.id]: solve(a),
        [b.id]: solve(b, { submission: { grid: "forged" } }),
        [c.id]: solve(c, { hinted: true }),
        "zz-999": solve(a),
      },
    };
    const result = await send(cookie, body);
    expect(result).toEqual({
      accepted: [a.id, c.id],
      refused: [b.id, "zz-999"],
      droppedSpends: 0,
    });
    const now = await progress(cookie);
    expect(now.balance).toBe(stars(a, c) - 1);
    expect(now.solves[a.id]).toEqual(solve(a));
    expect(now.solves[c.id]?.hinted).toBe(true);
    // Sent again: nothing more.
    expect(await send(cookie, body)).toEqual(result);
    expect(await progress(cookie)).toEqual(now);
  });

  it("keeps the account's own solve and earns", async () => {
    const cookie = await signIn("Own");
    await play(cookie, a);
    const before = await progress(cookie);
    await send(cookie, { solves: { [a.id]: solve(a, { ms: 1 }) } });
    expect(await progress(cookie)).toEqual(before);
  });

  it("takes the guest's spends once, as far as the stars go", async () => {
    const cookie = await signIn("Spends");
    await send(cookie, { solves: { [a.id]: solve(a), [b.id]: solve(b) } });
    const { balance } = await progress(cookie);
    const spends = Array.from({ length: balance + 2 }, (_, i) =>
      hintSpend(a.id, i + 1, NOW - 5000 + i),
    );
    const result = { accepted: [], refused: [], droppedSpends: 2 };
    expect(await send(cookie, { spends })).toEqual(result);
    expect((await progress(cookie)).balance).toBe(0);
    expect(await send(cookie, { spends })).toEqual(result);
    expect((await progress(cookie)).balance).toBe(0);
  });

  it("gets nothing from forged spends", async () => {
    const cookie = await signIn("Negative");
    const theme = themeSpend("mint", NOW);
    const spends = [
      { ...theme, amount: -8 },
      { ...theme, amount: 0 },
      { ...theme, kind: "earn" },
      { ...theme, id: "earn:gift", amount: 100 },
      { ...theme, id: "theme:gold" },
      theme, // cannot be paid
      null,
      "x",
    ];
    expect(await send(cookie, { spends })).toMatchObject({
      droppedSpends: spends.length,
    });
    expect(await progress(cookie)).toMatchObject({ balance: 0, ledger: [] });
  });

  it("takes only day solves that could have happened", async () => {
    const cookie = await signIn("Days");
    const before = addDays(a.added, -1);
    await send(cookie, {
      solves: { [a.id]: solve(a) },
      daySolves: {
        [a.added]: [a.id, b.id], // b was never solved
        [before]: [a.id], // not published yet
        [addDays(TODAY, 1)]: [a.id],
        [TODAY]: [a.id],
      },
      hearts: [b.id, a.id, "zz-999"],
      shares: 3,
    });
    await send(cookie, { hearts: [a.id], shares: 2 });
    expect(await progress(cookie)).toMatchObject({
      daySolves: { [a.added]: [a.id], [TODAY]: [a.id] },
      hearts: [b.id, a.id],
      shares: 3,
    });
  });

  it("pays a streak that needs imported days, but as imported", async () => {
    const days = Array.from({ length: 6 }, (_, i) => addDays(TODAY, -1 - i));
    const cookie = await signIn("Old streak");
    await send(cookie, {
      solves: { [a.id]: solve(a) },
      daySolves: Object.fromEntries(days.map((day) => [day, [a.id]])),
    });
    // The goals of 3, 5 and 7 days, all at once.
    expect((await play(cookie, a)).earned).toMatchObject({
      streak: STREAK_STARS[3] + STREAK_STARS[5] + STREAK_STARS[7],
    });
    expect(await isImported(cookie, "streak:7")).toBe(true);
  });

  it("pays a streak over an imported freeze, but as imported", async () => {
    const cookie = await signIn("Old freeze");
    await giveStars(cookie, 5);
    const day = (n: number) => NOW + n * 86_400_000;
    for (const n of [0, 1, 2, 4, 5, 6]) {
      vi.setSystemTime(day(n));
      await play(cookie, a);
    }
    vi.setSystemTime(day(7));
    // Bought "back then", for the day missed since.
    await send(cookie, { spends: [freezeSpend(1, day(2))] });
    // 5 and 7 days: 3 were paid before the missed one.
    expect((await play(cookie, a)).earned).toMatchObject({
      streak: STREAK_STARS[5] + STREAK_STARS[7],
    });
    expect(await isImported(cookie, "streak:7")).toBe(true);
  });

  it("pays a trio that needs imported solves, but as imported", async () => {
    const three = trio(allLevels, TODAY);
    const cookie = await signIn("Old trio");
    await send(cookie, {
      solves: Object.fromEntries(three.map((l) => [l.id, solve(l)])),
      daySolves: { [TODAY]: three.map((l) => l.id) },
    });
    expect((await play(cookie, a)).earned).toMatchObject({ trio: 3 });
    expect(await isImported(cookie, `trio:${TODAY}`)).toBe(true);

    const own = await signIn("Own trio");
    for (const l of three) await play(own, l);
    expect(await isImported(own, `trio:${TODAY}`)).toBe(false);
  });

  it("opens doors in their order and pays each level once", async () => {
    const cookie = await signIn("Guest doors");
    const { id } = behind(1);
    const body = {
      solves: { ...doors(3, 1, 2), [id]: solve(behind(1)) },
      daySolves: { [TODAY]: [doorId(1), id, doorId(4)] },
    };
    const result = await send(cookie, body);
    expect(result).toEqual({
      accepted: [id, doorId(1), doorId(2), doorId(3)],
      refused: [],
      droppedSpends: 0,
    });
    const now = await progress(cookie);
    expect(now.balance).toBe(stars(behind(1), behind(2), behind(3)));
    expect(Object.keys(now.solves)).toHaveLength(6);
    expect(now.daySolves).toEqual({ [TODAY]: [id] });
    expect(await send(cookie, body)).toEqual(result);
    expect(await progress(cookie)).toEqual(now);
  });

  it("takes the account's next door, also past those of guests", async () => {
    const cookie = await signIn("Door 4");
    await send(cookie, { solves: doors(1, 2, 3) });
    expect(await send(cookie, { solves: doors(4) })).toMatchObject({
      accepted: [doorId(4)],
      refused: [],
    });
  });

  it("refuses a door past the next one", async () => {
    const cookie = await signIn("Door too far");
    expect(await send(cookie, { solves: doors(1, 3) })).toMatchObject({
      accepted: [doorId(1)],
      refused: [doorId(3)],
    });
    expect((await progress(cookie)).solves).not.toHaveProperty(doorId(3));
  });

  it("refuses a body of the wrong shape or over 16 KB", async () => {
    const cookie = await signIn("Shape");
    await giveStars(cookie, 1);
    for (const body of [
      null,
      [],
      { solves: { [a.id]: { submission: 1 } } },
      { daySolves: { "2027-13-01": [a.id] } },
      { shares: -1 },
      { spends: ["x".repeat(17_000)] },
    ]) {
      const res = await post("/api/progress/import", body, cookie);
      expect(res.status).toBe(400);
    }
    expect((await progress(cookie)).balance).toBe(1);
  });
});
