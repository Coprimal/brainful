import { isDay, utcDay } from "../../core/day.ts";
import type { Picks } from "../../core/economy/daily.ts";
import {
  archiveSpend,
  balance,
  canSpend,
  freezeSpend,
  hintSpend,
  type LedgerEntry,
  themeSpend,
  timeSpend,
} from "../../core/economy/ledger.ts";
import { MAX_FREEZES, THEMES, type Theme } from "../../core/economy/rules.ts";
import { earnedOf, solveEntries, withSolve } from "../../core/economy/solve.ts";
import { freezeDays, streakOf } from "../../core/economy/streak.ts";
import type { LevelEntry } from "../../core/level.ts";
import { LEVEL_ID } from "../../core/level-id.ts";
import type { GameBackend, GameState, Solve, SpendResult } from "./game.ts";
import {
  parseJson,
  readText,
  type Store,
  storeKey,
  writeText,
} from "./storage.ts";

// A guest's game: one JSON value in this browser's localStorage. What was
// bought and which hints were taken are read from the ledger, never stored
// twice.

export const GUEST_KEY = storeKey("guest.v1");

/** What is stored: a guest's game, or the copy kept of an account's. */
export type GameData = Omit<GameState, "balance">;

export const EMPTY: GameData = {
  solves: {},
  daySolves: {},
  ledger: [],
  hearts: [],
  theme: null,
  shares: 0,
};

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
/** Also a time that a Date can hold. */
const isTime = (v: unknown): v is number => isCount(v) && v <= 8.64e15;
const isLevelId = (v: unknown): v is string =>
  typeof v === "string" && LEVEL_ID.test(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const entries = (v: unknown) => (isRecord(v) ? Object.entries(v) : []);

function readSolve(v: unknown): Solve | null {
  if (!isRecord(v) || !isTime(v.at) || !isCount(v.ms)) return null;
  // No flag: taken as hinted, which never earns more.
  const hinted = v.hinted !== false;
  return { at: v.at, ms: v.ms, hinted, submission: v.submission };
}

function readRow(v: unknown): LedgerEntry | null {
  if (!isRecord(v) || typeof v.id !== "string" || !isTime(v.at)) return null;
  if (v.kind !== "earn" && v.kind !== "spend") return null;
  if (!isCount(v.amount) || v.amount === 0) return null;
  if (typeof v.reason !== "string") return null;
  return {
    id: v.id,
    kind: v.kind,
    amount: v.amount,
    reason: v.reason as LedgerEntry["reason"],
    ...(isLevelId(v.levelId) ? { levelId: v.levelId } : {}),
    day: utcDay(v.at),
    at: v.at,
  };
}

/** Checked entry by entry: a bad one is dropped, the rest stays. */
export function readData(raw: unknown): GameData {
  if (!isRecord(raw)) return EMPTY;
  const ledger = new Map<string, LedgerEntry>();
  for (const v of list(raw.ledger)) {
    const row = readRow(v);
    if (row && !ledger.has(row.id)) ledger.set(row.id, row);
  }
  return {
    solves: Object.fromEntries(
      entries(raw.solves).flatMap(([id, v]) => {
        const solve = isLevelId(id) ? readSolve(v) : null;
        return solve ? [[id, solve]] : [];
      }),
    ),
    daySolves: Object.fromEntries(
      entries(raw.daySolves).flatMap(([day, v]) => {
        const ids = [...new Set(list(v).filter(isLevelId))];
        return isDay(day) && ids.length > 0 ? [[day, ids]] : [];
      }),
    ),
    ledger: [...ledger.values()],
    hearts: [...new Set(list(raw.hearts).filter(isLevelId))],
    theme:
      THEMES.find((t) => t === raw.theme && ledger.has(`theme:${t}`)) ?? null,
    shares: isCount(raw.shares) ? raw.shares : 0,
  };
}

type Play = { level: LevelEntry; dailyDay?: string; extensions: number };

export type Guest = GameBackend & {
  /** Reads the store again (another tab wrote it). */
  refresh(): void;
};

export function createGuest(deps: {
  store: Store | undefined;
  now(): number;
  /** The picks of these UTC days. */
  picks(days: readonly string[]): Promise<Picks>;
}): Guest {
  const { store, now } = deps;
  const listeners = new Set<() => void>();
  const plays = new Map<string, Play>();
  let text: string | null | undefined;
  let data = EMPTY;
  let state: GameState = { ...EMPTY, balance: 0 };
  /** Storage failed: the game goes on in this page only. */
  let pageOnly = false;

  /** Takes in what is stored now; true when it differs from what we hold. */
  function load(): boolean {
    if (pageOnly) return false;
    const stored = readText(GUEST_KEY, store);
    if (stored === undefined || stored === text) return false;
    text = stored;
    data = readData(parseJson(stored));
    state = { ...data, balance: balance(data.ledger) };
    return true;
  }
  function changed() {
    for (const listener of [...listeners]) listener();
  }
  /** Every change goes on top of the latest stored data: tabs share it. */
  function update(change: (data: GameData) => Partial<GameData>) {
    load();
    data = { ...data, ...change(data) };
    state = { ...data, balance: balance(data.ledger) };
    text = JSON.stringify(data);
    if (!writeText(GUEST_KEY, text, store)) pageOnly = true;
    changed();
  }

  /** The days whose picks a solve at `at` needs: its own and a past one it is for. */
  const daysFor = (at: number, dailyDay: string | undefined) => [
    utcDay(at),
    ...(dailyDay ? [dailyDay] : []),
  ];
  /** Each day on its own: one that fails is left out, the other still counts. */
  async function picksFor(at: number, dailyDay: string | undefined) {
    const found = await Promise.all(
      daysFor(at, dailyDay).map((day) => deps.picks([day]).catch(() => ({}))),
    );
    return Object.assign({}, ...found) as Picks;
  }

  /** Adds a spend, once: an id already in the ledger is paid for. */
  function spend(row: LedgerEntry, more: Partial<GameData> = {}): SpendResult {
    load();
    const paid = data.ledger.some((e) => e.id === row.id);
    if (!paid && !canSpend(data.ledger, row.amount)) {
      return { ok: false, reason: "stars" };
    }
    update((d) => ({
      ...more,
      ledger: paid ? d.ledger : [...d.ledger, row],
    }));
    return { ok: true };
  }

  load();
  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh() {
      if (load()) changed();
    },

    async start(level, { dailyDay } = {}) {
      // Ready by the time it is solved, in one request for both days.
      deps.picks(daysFor(now(), dailyDay)).catch(() => {});
      const id = `${now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      plays.set(id, { level, dailyDay, extensions: 0 });
      return id;
    },

    async solve(playId, submission, ms) {
      const play = plays.get(playId);
      if (!play) return { ok: false, reason: "unknown-play" };
      plays.delete(playId);
      const at = now();
      const { id } = play.level;
      load();
      const dailyDay = data.ledger.some((e) => e.id === "archive")
        ? play.dailyDay
        : undefined;
      // Without the picks the solve still counts, only not as a daily.
      const picks = await picksFor(at, dailyDay);
      load();
      const hinted = data.ledger.some(
        (e) => e.reason === "hint" && e.levelId === id,
      );
      const rows = solveEntries(
        { level: play.level, at, hinted, dailyDay },
        {
          levels: [],
          picks,
          daySolves: data.daySolves,
          ledger: data.ledger,
          solved: Object.hasOwn(data.solves, id),
        },
      );
      update((d) => ({
        ledger: [...d.ledger, ...rows],
        daySolves: withSolve(d.daySolves, utcDay(at), id),
        solves: Object.hasOwn(d.solves, id)
          ? d.solves
          : { ...d.solves, [id]: { at, ms, hinted, submission } },
      }));
      return { ok: true, earned: earnedOf(rows, hinted) };
    },

    async fail() {}, // only accounts are counted

    async takeHint(levelId, n) {
      return spend(hintSpend(levelId, n, now()));
    },

    async buy(item) {
      const at = now();
      if (item === "archive") return spend(archiveSpend(at));
      if (item === "freeze") {
        load();
        const { freezes } = streakOf(
          Object.keys(data.daySolves),
          freezeDays(data.ledger),
          utcDay(at),
        );
        if (freezes >= MAX_FREEZES) return { ok: false, reason: "full" };
        return spend(freezeSpend(freezes + 1, at));
      }
      // Only accounts buy these: the page has the sign-in instead
      if (item.startsWith("type:")) return { ok: false, reason: "network" };
      const theme = item.slice("theme:".length) as Theme;
      return spend(themeSpend(theme, at), { theme }); // bought: also chosen
    },

    async extendTime(playId) {
      const play = plays.get(playId);
      if (!play) return { ok: false, reason: "unknown-play" };
      const result = spend(timeSpend(playId, play.extensions + 1, now()));
      if (result.ok) play.extensions++;
      return result;
    },

    async setTheme(theme) {
      update((d) =>
        theme === null || d.ledger.some((e) => e.id === `theme:${theme}`)
          ? { theme }
          : {},
      );
    },

    async toggleHeart(levelId) {
      update(({ hearts }) => ({
        hearts: hearts.includes(levelId)
          ? hearts.filter((id) => id !== levelId)
          : [...hearts, levelId],
      }));
    },

    async share() {
      update(({ shares }) => ({ shares: shares + 1 }));
    },
  };
}
