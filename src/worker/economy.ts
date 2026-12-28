import type { DaySolves } from "../core/economy/daily.ts";
import type { LedgerEntry } from "../core/economy/ledger.ts";
import { typePrice } from "../core/economy/rules.ts";

// The ledger in D1. What a solve earns and what a spend costs is decided in
// src/core/economy, for guests and accounts alike; this only reads and writes.

type LedgerRow = Omit<LedgerEntry, "levelId"> & {
  levelId: string | null;
  imported: number;
};
type DayRow = { day: string; levelId: string; imported: number };
/** A row to write; `imported` ones never count on the weekly board. */
type NewEntry = LedgerEntry & { imported?: 0 | 1 };

type Game = { ledger: LedgerEntry[]; daySolves: DaySolves };
/** `live` is only what was done on this account, without what was imported. */
export type PlayerGame = Game & { live: Game };

function gameOf(ledger: LedgerRow[], days: DayRow[]): Game {
  const daySolves: Record<string, string[]> = {};
  for (const { day, levelId } of days) {
    daySolves[day] ??= [];
    daySolves[day].push(levelId);
  }
  return {
    ledger: ledger.map(({ levelId, imported: _, ...row }) =>
      levelId ? { ...row, levelId } : row,
    ),
    daySolves,
  };
}

export async function readGame(
  env: Env,
  playerId: string,
): Promise<PlayerGame> {
  const [ledger, days] = await env.DB.batch([
    env.DB.prepare(
      `SELECT id, kind, amount, reason, level_id AS levelId, day, at,
         imported
       FROM ledger WHERE player_id = ? ORDER BY at, id`,
    ).bind(playerId),
    env.DB.prepare(
      `SELECT day, level_id AS levelId, imported
       FROM day_solves WHERE player_id = ? ORDER BY day`,
    ).bind(playerId),
  ]);
  const ledgerRows = (ledger?.results ?? []) as LedgerRow[];
  const dayRows = (days?.results ?? []) as DayRow[];
  return {
    ...gameOf(ledgerRows, dayRows),
    live: gameOf(
      ledgerRows.filter((r) => !r.imported),
      dayRows.filter((r) => !r.imported),
    ),
  };
}

// One bound JSON value whatever the number of rows.
const INSERT = `INSERT OR IGNORE INTO ledger
  (player_id, id, kind, amount, reason, level_id, day, at, imported)
  SELECT ?1, value->>'id', value->>'kind', value->>'amount', value->>'reason',
    value->>'levelId', value->>'day', value->>'at',
    coalesce(value->>'imported', 0)
  FROM json_each(?2)`;

/**
 * Adds a solve's rows; one that is there already stays as it is. In a batch,
 * goes before the solve itself: the rows only a first solve earns are left
 * out when the level turns out to be solved by then.
 */
export const addEarns = (
  env: Env,
  playerId: string,
  rows: readonly NewEntry[],
) =>
  env.DB.prepare(
    `${INSERT} WHERE value->>'reason' NOT IN ('solve', 'daily')
       OR NOT EXISTS (SELECT 1 FROM solves
         WHERE player_id = ?1 AND level_id = value->>'levelId')`,
  ).bind(playerId, JSON.stringify(rows));

/**
 * Adds new spends, all or none: only when the balance pays for them, checked
 * by the same statement, so two tabs can never spend the same star.
 */
export const addSpends = (
  env: Env,
  playerId: string,
  rows: readonly NewEntry[],
) =>
  env.DB.prepare(
    `${INSERT} WHERE (SELECT coalesce(sum(iif(kind = 'earn', amount, -amount)), 0)
         FROM ledger WHERE player_id = ?1)
       >= (SELECT sum(value->>'amount') FROM json_each(?2))`,
  ).bind(playerId, JSON.stringify(rows));

/** Whether the player may play the type: it is free, or they bought it. */
export const ownsType = async (env: Env, playerId: string, type: string) =>
  typePrice(type) === undefined ||
  (await hasRow(env, playerId, `type:${type}`).first()) !== null;

/** Whether the ledger has this row: after `addSpends`, whether it is paid. */
export const hasRow = (env: Env, playerId: string, id: string) =>
  env.DB.prepare("SELECT 1 FROM ledger WHERE player_id = ? AND id = ?").bind(
    playerId,
    id,
  );
