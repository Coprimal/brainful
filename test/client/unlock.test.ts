import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchBadges } from "../../src/client/badges/unlock.ts";
import type { GameState } from "../../src/client/store/game.ts";
import { picksOf } from "../../src/core/economy/daily.ts";
import type { LevelEntry } from "../../src/core/level.ts";

const T = Date.UTC(2026, 2, 10, 12);
const LEVELS: LevelEntry[] = [
  {
    id: "gems-1",
    type: "gems",
    no: 1,
    difficulty: "easy",
    added: "2026-01-01",
  },
];
const EMPTY: GameState = {
  solves: {},
  daySolves: {},
  ledger: [],
  balance: 0,
  hearts: [],
  theme: null,
  shares: 0,
};
const HEARTED: GameState = { ...EMPTY, hearts: ["gems-1"] };

function watch(start = EMPTY) {
  let state = start;
  let listener = () => {};
  const at = {
    player: "p1" as string | undefined,
    admin: false,
    hidden: false,
  };
  const shown: string[][] = [];
  let asked = 0;
  watchBadges({
    game: {
      state: () => state,
      subscribe: (l) => {
        listener = l;
        return () => {};
      },
    },
    player: () => at.player,
    admin: () => at.admin,
    own: async ({ daySolves }) => {
      asked++;
      return {
        levels: LEVELS,
        picks: picksOf(LEVELS, Object.keys(daySolves)),
      };
    },
    types: ["gems"],
    now: () => T,
    hidden: () => at.hidden,
    show: (badges) => shown.push(badges.map((b) => b.id)),
  });
  const change = async (next: GameState) => {
    state = next;
    listener();
    await vi.runAllTimersAsync();
  };
  return { at, shown, change, asked: () => asked };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("unlocked badges", () => {
  it("shows all the badges of one change together, and each only once", async () => {
    const { shown, change } = watch();
    const solve = { at: T, ms: 90_000, hinted: true, submission: null };
    await change({ ...EMPTY, shares: 1, solves: { "gems-1": solve } });
    expect(shown).toEqual([["first-solve", "first-share", "type-gems-1"]]);
    await change(EMPTY);
    await change({ ...EMPTY, shares: 1 });
    expect(shown).toHaveLength(1);
  });

  it("says nothing of badges the player had, or that another tab got", async () => {
    const had = watch(HEARTED);
    await had.change({ ...HEARTED, theme: null });
    expect(had.shown).toEqual([]);

    const other = watch();
    other.at.hidden = true;
    await other.change(HEARTED);
    other.at.hidden = false;
    await other.change({ ...HEARTED });
    expect(other.shown).toEqual([]);
  });

  it("does not celebrate a sign-in: that game was played before", async () => {
    const { at, shown, change } = watch();
    at.player = undefined;
    await change({ ...EMPTY });
    at.player = "p2";
    await change(HEARTED);
    expect(shown).toEqual([]);
    await change({ ...HEARTED, shares: 1 });
    expect(shown).toEqual([["first-share"]]);
  });

  it("asks for nothing when the player changes before the count", async () => {
    const { at, shown, change, asked } = watch();
    const hearted = change(HEARTED);
    at.player = undefined; // signed out within the delay
    await Promise.all([hearted, change({ ...EMPTY })]);
    expect(asked()).toBe(0);
    expect(shown).toEqual([]);
  });

  it("celebrates neither for a guest nor in admin mode", async () => {
    const guest = watch();
    guest.at.player = undefined;
    await guest.change({ ...EMPTY });
    await guest.change(HEARTED);
    expect(guest.shown).toEqual([]);

    const admin = watch();
    admin.at.admin = true;
    await admin.change(HEARTED);
    expect(admin.shown).toEqual([]);
  });
});
