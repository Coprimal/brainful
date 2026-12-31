import type { LedgerEntry } from "../core/economy/ledger.ts";
import type { LevelEntry } from "../core/level.ts";
import { isGenerated } from "../core/level-id.ts";
import { publish } from "../core/level-rows.ts";
import { catalogue } from "./catalogue.ts";

// The reserve opens by itself: when a signed-in player solves a level and has few
// unsolved ones left in a band (one difficulty of a type), the type's next levels
// come out.
// The owner hears of it when few are left to come.

/** Unsolved levels left in a band when its player is near the end. */
export const LOW = 5;

/** Levels per release, of all difficulties: they come out by number. */
export const BATCH = 20;

/** Levels left in a type's reserve when the owner should load more. */
export const LOW_RESERVE = 2 * BATCH;

/** Sends the owner a mail. */
export type Send = (subject: string, text: string) => Promise<void>;

/**
 * Whether a player who has just solved `levelId` has `LOW` or fewer levels left
 * in any band of its type. Any band, and also after a replay: a band emptied on
 * the day of a release has no first solve left that could open the next one.
 * Only the super hard band does not count: nobody here knows who plays it, and
 * a type with a few such levels would open its reserve on every solve.
 * `ledger` was read before that solve.
 */
export function fewLeft(
  ofType: readonly LevelEntry[],
  levelId: string,
  ledger: readonly LedgerEntry[],
): boolean {
  const solved = new Set(
    ledger.flatMap((e) => (e.reason === "solve" && e.levelId) || []),
  ).add(levelId);
  // Only the bands the type has: one without levels is not near its end.
  const left = new Map<string, number>();
  for (const { id, difficulty } of ofType) {
    if (difficulty === "superhard") continue;
    left.set(
      difficulty,
      (left.get(difficulty) ?? 0) + (solved.has(id) ? 0 : 1),
    );
  }
  return [...left.values()].some((n) => n <= LOW);
}

/**
 * A signed-in player is near the end of a band of `type`: releases its next
 * levels, and tells the owner when few are left, at most once a UTC day.
 */
export async function nearEnd(
  env: Env,
  type: string,
  today: string,
  send: Send,
): Promise<void> {
  const { ofType, reserve } = await catalogue(env);
  // Only spares the writes: this catalogue may be behind, so the statements
  // themselves see to it that a type opens once a day, and never for a past one.
  const released = ofType(type).some(
    (e) => isGenerated(e.id) && e.added === today,
  );
  if (!released && (reserve.get(type) ?? 0) > 0) {
    await env.DB.batch(
      publish(type, today, BATCH).map(({ sql, params }) =>
        env.DB.prepare(sql).bind(...params),
      ),
    );
  }
  // One statement, so that of two solves at once only one sends. The number is
  // the one after the release, which the catalogue above does not know yet.
  const left = await env.DB.prepare(
    `UPDATE level_lists SET noticed = ?1
     WHERE type = ?2 AND reserve <= ${LOW_RESERVE}
       AND (noticed IS NULL OR noticed < ?1)
     RETURNING reserve`,
  )
    .bind(today, type)
    .first<number>("reserve");
  if (left === null) return;
  const state =
    left === 0
      ? "has no reserve left and a player is near the end"
      : `has ${left} ${left === 1 ? "level" : "levels"} left in reserve`;
  await send(
    `Brainful: ${type} ${state}`,
    `The puzzle type ${type} ${state}. Load more levels of this type.`,
  );
}
