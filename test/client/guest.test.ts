import { describe, expect, it } from "vitest";
import {
  createGuest,
  GUEST_KEY,
  readData,
} from "../../src/client/store/guest.ts";
import { picksOf, puzzleOfDay, trio } from "../../src/core/economy/daily.ts";
import {
  archiveSpend,
  hintSpend,
  solveEarn,
  themeSpend,
} from "../../src/core/economy/ledger.ts";
import { TRIO_STARS } from "../../src/core/economy/rules.ts";
import type { LevelEntry } from "../../src/core/level.ts";

const T = Date.UTC(2026, 2, 10, 12);
const DAY_MS = 86_400_000;
const LEVELS: LevelEntry[] = ["gems", "maze", "trail", "blocks"].flatMap(
  (type) =>
    (["easy", "medium", "hard"] as const).map((difficulty) => ({
      id: `${type}-${difficulty}`,
      type,
      no: 1,
      difficulty,
      added: "2026-01-01",
    })),
);
const daily = puzzleOfDay(LEVELS, "2026-03-10") as LevelEntry;
const others = LEVELS.filter((l) => l.id !== daily.id);

function memory(initial?: unknown) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(GUEST_KEY, JSON.stringify(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

function guestOf(
  store: Parameters<typeof createGuest>[0]["store"] = memory(),
  picks = (days: readonly string[]) => Promise.resolve(picksOf(LEVELS, days)),
) {
  const clock = { now: T };
  const guest = createGuest({ store, now: () => clock.now, picks });
  const solve = async (level: LevelEntry, dailyDay?: string) =>
    guest.solve(await guest.start(level, { dailyDay }), { x: 1 }, 5000);
  return { guest, clock, solve };
}

/** A store whose ledger already holds this many stars. */
const rich = (amount: number) =>
  memory({ ledger: [solveEarn("old-level", amount, T - 9 * DAY_MS)] });

describe("guest solves", () => {
  it("stores the first solve and its stars; a repeat adds nothing", async () => {
    const store = memory();
    const { guest, clock, solve } = guestOf(store);
    const level = others[0];
    const first = await solve(level);
    expect(first).toMatchObject({ ok: true, earned: { noHint: 1, daily: 0 } });
    const { balance, solves } = guest.state();
    expect(solves[level.id]).toEqual({
      at: T,
      ms: 5000,
      hinted: false,
      submission: { x: 1 },
    });
    clock.now += 1000;
    expect(await solve(level)).toEqual({
      ok: true,
      earned: { base: 0, noHint: 0, daily: 0, trio: 0, streak: 0 },
    });
    expect(guest.state().balance).toBe(balance);
    expect(guest.state().solves).toEqual(solves);
    // Another page of the same browser sees the same game.
    expect(guestOf(store).guest.state()).toEqual(guest.state());
  });

  it("doubles today's puzzle; a past one only with the archive", async () => {
    const today = await guestOf().solve(daily);
    if (!today.ok) throw new Error("not saved");
    expect(today.earned.daily).toBe(today.earned.base + today.earned.noHint);

    const past = Array.from({ length: 60 }, (_, i) =>
      new Date(T - (i + 1) * DAY_MS).toISOString().slice(0, 10),
    ).find((d) => puzzleOfDay(LEVELS, d)?.id !== daily.id) as string;
    const level = puzzleOfDay(LEVELS, past) as LevelEntry;
    expect(await guestOf().solve(level, past)).toMatchObject({
      earned: { daily: 0 },
    });
    const owner = memory({
      ledger: [
        solveEarn("old-level", 10, T - DAY_MS),
        archiveSpend(T - DAY_MS),
      ],
    });
    const paid = await guestOf(owner).solve(level, past);
    expect(paid.ok && paid.earned.daily).toBeGreaterThan(0);
  });

  it("pays the trio's bonus with the last of the day's three", async () => {
    const { solve } = guestOf();
    const bonus: number[] = [];
    for (const level of trio(LEVELS, "2026-03-10")) {
      const solved = await solve(level);
      bonus.push(solved.ok ? solved.earned.trio : -1);
    }
    expect(bonus).toEqual([0, 0, TRIO_STARS]);
  });

  it("a hint costs the no-hint star, even one taken in an earlier play", async () => {
    const { guest, solve } = guestOf(rich(5));
    const level = others[0];
    expect(await guest.takeHint(level.id, 1)).toEqual({ ok: true });
    expect(await solve(level)).toMatchObject({ earned: { noHint: 0 } });
    expect(guest.state().solves[level.id].hinted).toBe(true);
  });

  it("counts a play once, and none it did not start", async () => {
    const { guest } = guestOf();
    const play = await guest.start(others[0]);
    expect((await guest.solve(play, {}, 1)).ok).toBe(true);
    expect(await guest.solve(play, {}, 1)).toEqual({
      ok: false,
      reason: "unknown-play",
    });
  });

  it("pays today's stars when the archive day cannot load", async () => {
    const past = "2026-03-01";
    const owner = memory({ ledger: [archiveSpend(T - DAY_MS)] });
    const { solve } = guestOf(owner, (days) =>
      days.includes(past)
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(picksOf(LEVELS, days)),
    );
    const solved = await solve(daily, past);
    expect(solved.ok && solved.earned.daily).toBeGreaterThan(0);
  });

  it("still counts a solve when the level lists cannot load", async () => {
    const { guest, solve } = guestOf(memory(), () =>
      Promise.reject(new Error("offline")),
    );
    expect(await solve(daily)).toMatchObject({
      ok: true,
      earned: { daily: 0 },
    });
    expect(guest.state().balance).toBeGreaterThan(0);
  });
});

describe("guest spending", () => {
  it("a hint is paid once per number, and only with a star", async () => {
    const { guest } = guestOf(rich(1));
    expect((await guest.takeHint("maze-easy", 1)).ok).toBe(true);
    expect((await guest.takeHint("maze-easy", 1)).ok).toBe(true); // free again
    expect(guest.state().balance).toBe(0);
    expect(await guest.takeHint("maze-easy", 2)).toEqual({
      ok: false,
      reason: "stars",
    });
  });

  it("extends a play it started, one star each time", async () => {
    const { guest } = guestOf(rich(2));
    const play = await guest.start(others[0]);
    expect((await guest.extendTime(play)).ok).toBe(true);
    expect((await guest.extendTime(play)).ok).toBe(true);
    expect((await guest.extendTime(play)).ok).toBe(false);
    expect(guest.state().balance).toBe(0);
    expect((await guest.extendTime("other")).ok).toBe(false);
  });

  it("holds two freezes at most, buys a theme once and picks it", async () => {
    const { guest } = guestOf(rich(40));
    expect((await guest.buy("freeze")).ok).toBe(true);
    expect((await guest.buy("freeze")).ok).toBe(true);
    expect(await guest.buy("freeze")).toEqual({ ok: false, reason: "full" });
    await guest.buy("theme:mint");
    await guest.buy("theme:lilac");
    await guest.buy("theme:mint");
    expect(guest.state()).toMatchObject({ balance: 14, theme: "mint" });
  });
});

describe("guest store", () => {
  it("two tabs add to each other's changes", async () => {
    const store = memory();
    const a = guestOf(store);
    const b = guestOf(store);
    let told = 0;
    b.guest.subscribe(() => told++);
    await a.guest.toggleHeart("maze-easy");
    b.guest.refresh();
    expect(told).toBe(1);
    await b.guest.toggleHeart("gems-easy");
    await a.guest.share();
    expect(a.guest.state()).toMatchObject({
      hearts: ["maze-easy", "gems-easy"],
      shares: 1,
    });
    await a.guest.toggleHeart("maze-easy");
    expect(a.guest.state().hearts).toEqual(["gems-easy"]);
  });

  it("goes on in this page when storage is blocked or full", async () => {
    const fail = () => {
      throw new Error("blocked");
    };
    const full = { getItem: () => null, setItem: fail, removeItem: fail };
    for (const store of [undefined, full, { ...full, getItem: fail }]) {
      const { guest, solve } = guestOf(store);
      expect((await solve(others[0])).ok).toBe(true);
      await guest.toggleHeart("maze-easy");
      expect(Object.keys(guest.state().solves)).toEqual([others[0].id]);
      expect(guest.state().hearts).toEqual(["maze-easy"]);
    }
  });

  it("drops bad entries and keeps the good ones", () => {
    const good = hintSpend("maze-easy", 1, T);
    const empty = readData(undefined);
    for (const junk of [null, 3, "x", [], {}, { solves: 1, ledger: {} }]) {
      expect(readData(junk)).toEqual(empty);
    }
    expect(
      readData({
        solves: {
          "maze-easy": { at: T, ms: 1, submission: [1] },
          "gems-easy": { at: "x", ms: 1 },
          "Bad id": { at: T, ms: 1 },
        },
        daySolves: {
          "2026-03-10": ["maze-easy", "maze-easy", 3],
          "2026-02-31": ["maze-easy"],
          "2026-03-11": [],
        },
        ledger: [
          good,
          good,
          { ...good, id: "a", amount: -5 },
          { ...good, id: "b", at: 1e300 },
          { ...good, id: "c", kind: "gift" },
          null,
        ],
        hearts: ["maze-easy", "maze-easy", null],
        theme: "mint", // never bought
        shares: -1,
      }),
    ).toEqual({
      solves: {
        "maze-easy": { at: T, ms: 1, hinted: true, submission: [1] },
      },
      daySolves: { "2026-03-10": ["maze-easy"] },
      ledger: [good],
      hearts: ["maze-easy"],
      theme: null,
      shares: 0,
    });
    const owned = { ledger: [themeSpend("mint", T)], theme: "mint" };
    expect(readData(owned).theme).toBe("mint");
  });
});
