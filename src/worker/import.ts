import { z } from "zod";
import { isDay, utcDay } from "../core/day.ts";
import { mergeImported, solveEarn } from "../core/economy/ledger.ts";
import { earnFor } from "../core/economy/stars.ts";
import { LevelId } from "../core/level.ts";
import { levelType } from "../core/registry.ts";
import { badRequest, json, parseBody } from "./api.ts";
import { addEarns, addSpends, readGame } from "./economy.ts";
import { levels } from "./levels.ts";
import type { Call } from "./play.ts";

// A guest's progress, taken into the account they sign in to. Everything here
// was in the player's hands: solves are checked again, stars are worked out
// again, spends only count at their exact price while the balance lasts. All
// of it can be sent again without changing anything.

const Count = z.int().min(0);
const Import = z.object({
  solves: z
    .record(
      LevelId,
      z.object({
        submission: z.unknown(),
        // Shown to this player only: when, and how long it took.
        at: Count,
        ms: Count,
        hinted: z.boolean(),
      }),
    )
    .default({}),
  spends: z.array(z.unknown()).default([]),
  daySolves: z.record(z.string().refine(isDay), z.array(LevelId)).default({}),
  hearts: z.array(LevelId).default([]),
  shares: Count.max(1_000_000).default(0),
});

/**
 * `POST /api/progress/import` →
 * `{ accepted, refused, droppedSpends }`. The client splits the progress over
 * several calls, solves first: the spends need their stars, the day solves
 * need the solves.
 */
export async function importProgress({ request, env, player }: Call) {
  const body = await parseBody(request, Import);
  if (!body) return badRequest();
  const now = Date.now();
  const today = utcDay(now);
  const { ledger } = await readGame(env, player.id);
  const solved = new Set(
    ledger.flatMap((e) => (e.reason === "solve" && e.levelId) || []),
  );

  const accepted: string[] = [];
  const refused: string[] = [];
  const solves = [];
  const earns = [];
  for (const [id, solve] of Object.entries(body.solves)) {
    const level = levels.get(id);
    if (solved.has(id)) {
      accepted.push(id); // the account's own solve stays
    } else if (
      level &&
      levelType(level.type)?.verify(level, solve.submission).ok
    ) {
      accepted.push(id);
      solved.add(id);
      const hinted =
        solve.hinted ||
        ledger.some((e) => e.reason === "hint" && e.levelId === id);
      const stars = earnFor({
        difficulty: level.difficulty,
        hinted,
        isDaily: false,
        firstSolve: true,
      });
      const earn = solveEarn(id, stars.solve, now);
      earns.push({ ...earn, imported: 1 as const });
      solves.push({
        id,
        at: Math.min(solve.at, now),
        ms: solve.ms,
        hinted: hinted ? 1 : 0,
        submission: JSON.stringify(solve.submission),
      });
    } else refused.push(id);
  }
  const { added, paid } = mergeImported([...ledger, ...earns], body.spends);

  // Only days a solved level could have been solved on.
  const days = Object.entries(body.daySolves).flatMap(([day, ids]) =>
    ids.flatMap((id) => {
      const added = solved.has(id) && levels.get(id)?.added;
      return added && added <= day && day <= today ? [{ day, id }] : [];
    }),
  );

  const results = await env.DB.batch([
    addEarns(env, player.id, earns),
    env.DB.prepare(
      `INSERT OR IGNORE INTO solves
       (player_id, level_id, solved_at, duration_ms, hinted, submission)
       SELECT ?1, value->>'id', value->>'at', value->>'ms', value->>'hinted',
         value->>'submission' FROM json_each(?2)`,
    ).bind(player.id, JSON.stringify(solves)),
    addSpends(
      env,
      player.id,
      added.map((row) => ({ ...row, imported: 1 as const })),
    ),
    env.DB.prepare(
      `INSERT OR IGNORE INTO day_solves (player_id, day, level_id, imported)
       SELECT ?1, value->>'day', value->>'id', 1 FROM json_each(?2)`,
    ).bind(player.id, JSON.stringify(days)),
    env.DB.prepare(
      `INSERT OR IGNORE INTO favorites (player_id, level_id, at)
       SELECT ?1, value, ?3 + key FROM json_each(?2)`,
    ).bind(
      player.id,
      JSON.stringify(body.hearts.filter((id) => levels.has(id))),
      now,
    ),
    env.DB.prepare(
      "UPDATE players SET shares = max(shares, ?) WHERE id = ?",
    ).bind(body.shares, player.id),
  ]);
  // The stars were spent meanwhile: no spend was taken. Sent again, it works.
  if (results[2]?.meta.changes !== added.length) {
    return json({ error: "conflict" }, 409);
  }
  return json({
    accepted,
    refused,
    droppedSpends: body.spends.length - paid.length,
  });
}
