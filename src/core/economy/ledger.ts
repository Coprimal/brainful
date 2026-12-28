import { utcDay } from "../day.ts";
import { LEVEL_ID } from "../level-id.ts";
import {
  ARCHIVE_PRICE,
  FREEZE_PRICE,
  HINT_PRICE,
  STREAK_STARS,
  THEME_PRICE,
  THEMES,
  type Theme,
  TIME_PRICE,
  TRIO_STARS,
  typePrice,
} from "./rules.ts";

// The star ledger: one row per earn or spend. The balance is only ever their
// sum. A row's id says what it is for, so writing the same event twice (a
// retry, two tabs, an import) changes nothing.

export type Reason =
  | "solve"
  | "daily"
  | "trio"
  | "streak"
  | "hint"
  | "freeze"
  | "theme"
  | "archive"
  | "type"
  | "time";

export type LedgerEntry = {
  id: string;
  kind: "earn" | "spend";
  /** Always positive; `kind` gives the sign. */
  amount: number;
  reason: Reason;
  levelId?: string;
  /** The UTC day of `at`. */
  day: string;
  /** Epoch milliseconds. */
  at: number;
};

type Row = Omit<LedgerEntry, "kind" | "day">;
const earn = (row: Row): LedgerEntry => ({
  ...row,
  kind: "earn",
  day: utcDay(row.at),
});
const spend = (row: Row): LedgerEntry => ({
  ...row,
  kind: "spend",
  day: utcDay(row.at),
});

export const solveEarn = (levelId: string, amount: number, at: number) =>
  earn({ id: `earn:${levelId}`, reason: "solve", levelId, amount, at });

/** `dailyDay` is the day whose puzzle it was: today, or one of the archive. */
export const dailyEarn = (
  levelId: string,
  dailyDay: string,
  amount: number,
  at: number,
) =>
  earn({
    id: `daily:${levelId}:${dailyDay}`,
    reason: "daily",
    levelId,
    amount,
    at,
  });

export const trioEarn = (at: number) =>
  earn({ id: `trio:${utcDay(at)}`, reason: "trio", amount: TRIO_STARS, at });

export const streakEarn = (days: number, at: number) =>
  earn({
    id: `streak:${days}`,
    reason: "streak",
    amount: STREAK_STARS[days],
    at,
  });

/** The n-th hint taken on a level (from 1). */
export const hintSpend = (levelId: string, n: number, at: number) =>
  spend({
    id: `hint:${levelId}:${n}`,
    reason: "hint",
    levelId,
    amount: HINT_PRICE,
    at,
  });

/**
 * `owned` counts the freezes held after buying this one (1 or 2). `day` is the
 * day they were counted for: it is only for the id, the row's day is `at`'s.
 */
export const freezeSpend = (owned: number, at: number, day = utcDay(at)) =>
  spend({
    id: `freeze:${day}:${owned}`,
    reason: "freeze",
    amount: FREEZE_PRICE,
    at,
  });

export const themeSpend = (theme: Theme, at: number) =>
  spend({ id: `theme:${theme}`, reason: "theme", amount: THEME_PRICE, at });

export const archiveSpend = (at: number) =>
  spend({ id: "archive", reason: "archive", amount: ARCHIVE_PRICE, at });

export const typeSpend = (type: string, amount: number, at: number) =>
  spend({ id: `type:${type}`, reason: "type", amount, at });

/** Whether who has this ledger may play the type: it is free, or bought. */
export const hasType = (
  entries: readonly LedgerEntry[],
  type: string,
): boolean =>
  typePrice(type) === undefined || entries.some((e) => e.id === `type:${type}`);

/** The n-th extension of one attempt (from 1). */
export const timeSpend = (attemptId: string, n: number, at: number) =>
  spend({
    id: `time:${attemptId}:${n}`,
    reason: "time",
    amount: TIME_PRICE,
    at,
  });

export const balance = (entries: readonly LedgerEntry[]): number =>
  entries.reduce(
    (sum, e) => sum + (e.kind === "earn" ? e.amount : -e.amount),
    0,
  );

export const canSpend = (
  entries: readonly LedgerEntry[],
  amount: number,
): boolean => balance(entries) >= amount;

/**
 * The one valid spend of a guest with this id made at `at`, or null. A puzzle
 * type is none: only accounts buy one.
 */
function spendOf(id: string, at: number): LedgerEntry | null {
  const [name, a, b, ...rest] = id.split(":");
  if (rest.length > 0) return null;
  const n = /^[1-9]\d{0,3}$/.test(b ?? "") ? Number(b) : 0;
  let row: LedgerEntry | null = null;
  if (name === "hint" && LEVEL_ID.test(a ?? "") && n > 0) {
    row = hintSpend(a, n, at);
  } else if (name === "freeze" && (n === 1 || n === 2)) {
    row = freezeSpend(n, at);
  } else if (name === "theme") {
    const theme = THEMES.find((t) => t === a);
    row = theme ? themeSpend(theme, at) : null;
  } else if (name === "archive") {
    row = archiveSpend(at);
  } else if (name === "time" && /^[\w-]{1,64}$/.test(a ?? "") && n > 0) {
    row = timeSpend(a, n, at);
  }
  // Built again from its parts, so a freeze of another day or a stray part fails.
  return row?.id === id ? row : null;
}

const MAX_AT = Date.UTC(9999, 11, 31);

/**
 * Adds a guest's spends to an account's ledger. `imported` is untrusted: only
 * a spend with a known id and its exact price counts, and everything else in
 * the row is worked out again from the id and the time. Earns are never taken
 * from here (the server derives them from the solves it verified). In time
 * order; a spend the balance cannot pay is dropped.
 */
export function mergeImported(
  server: readonly LedgerEntry[],
  imported: readonly unknown[],
): {
  /** The rows to add. */
  added: LedgerEntry[];
  /** Imported ids that are paid for, now or before (a retried import). */
  paid: string[];
} {
  const spends = imported
    .flatMap((raw) => {
      if (typeof raw !== "object" || raw === null) return [];
      const { id, kind, amount, at } = raw as Record<string, unknown>;
      if (typeof id !== "string" || kind !== "spend") return [];
      if (typeof at !== "number" || !Number.isSafeInteger(at)) return [];
      if (at < 0 || at > MAX_AT) return [];
      const row = spendOf(id, at);
      return row && row.amount === amount ? [row] : [];
    })
    .sort((a, b) => a.at - b.at);
  const known = new Set(server.map((e) => e.id));
  const added: LedgerEntry[] = [];
  const paid = new Set<string>();
  let left = balance(server);
  for (const row of spends) {
    if (!known.has(row.id)) {
      if (row.amount > left) continue;
      left -= row.amount;
      known.add(row.id);
      added.push(row);
    }
    paid.add(row.id);
  }
  return { added, paid: [...paid] };
}
