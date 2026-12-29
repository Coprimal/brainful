import { z } from "zod";
import { isDay, utcDay } from "../core/day.ts";
import { DOOR_HINTS, doorNo } from "../core/doors.ts";
import { hasType, mergeImported, solveEarn } from "../core/economy/ledger.ts";
import { earnFor } from "../core/economy/stars.ts";
import { LevelId } from "../core/level.ts";
import { levelType } from "../core/registry.ts";
import { badRequest, json, parseBody } from "./api.ts";
import { catalogue, levelsOf } from "./catalogue.ts";
import { levelIdOf, openedDoors } from "./doors.ts";
import { addEarns, addSpends, readGame } from "./economy.ts";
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
/** A door's hint past those it sells. */
const PastHints = z.object({
  id: z.string().regex(new RegExp(`^hint:door-\\d+:(?![1-${DOOR_HINTS}]$)`)),
});

/**
 * `POST /api/progress/import` →
 * `{ accepted, refused, droppedSpends }`. The client splits the progress over
 * several calls, solves first: the spends need their stars, the day solves
 * need the solves. A level of a puzzle type that the account has not bought is
 * refused. A door is taken only when it is the account's next one; its
 * solve is also one of the level behind it, which the answer never names.
 */
export async function importProgress({ request, env, player }: Call) {
  const body = await parseBody(request, Import);
  if (!body) return badRequest();
  const { byId } = await catalogue(env);
  const now = Date.now();
  const today = utcDay(now);
  const { ledger } = await readGame(env, player.id);
  const solved = new Set(
    ledger.flatMap((e) => (e.reason === "solve" && e.levelId) || []),
  );
  let opened = await openedDoors(env, player.id); // not in the ledger

  const accepted: string[] = [];
  const refused: string[] = [];
  const solves = [];
  const earns = [];
  // The doors last and by number: each opens the next one.
  const sent = Object.entries(body.solves).sort(
    ([x], [y]) => (doorNo(x) ?? 0) - (doorNo(y) ?? 0),
  );
  const boards = await levelsOf(
    env,
    sent.map(([id]) => levelIdOf(id)),
  );
  for (const [id, solve] of sent) {
    const no = doorNo(id);
    const level = boards.get(levelIdOf(id));
    if (no === null ? solved.has(id) : no <= opened) {
      accepted.push(id); // the account's own solve stays
    } else if (
      level &&
      (no === null ? hasType(ledger, level.type) : no === opened + 1) &&
      levelType(level.type)?.verify(level, solve.submission).ok
    ) {
      accepted.push(id);
      const hinted =
        solve.hinted ||
        ledger.some(
          (e) =>
            e.reason === "hint" && (e.levelId === id || e.levelId === level.id),
        );
      const row = {
        id: level.id,
        at: Math.min(solve.at, now),
        ms: solve.ms,
        hinted: hinted ? 1 : 0,
        submission: JSON.stringify(solve.submission),
      };
      solves.push(row);
      if (no !== null) {
        opened = no;
        // Ranked by when it was opened, so never the time the client says.
        solves.push({ ...row, id, at: now });
      }
      if (solved.has(level.id)) continue; // paid before
      solved.add(level.id);
      const stars = earnFor({
        difficulty: level.difficulty,
        hinted,
        isDaily: false,
        firstSolve: true,
      });
      const earn = solveEarn(level.id, stars.solve, now);
      earns.push({ ...earn, imported: 1 as const });
    } else refused.push(id);
  }
  const spends = body.spends.filter((s) => !PastHints.safeParse(s).success);
  const { added, paid } = mergeImported([...ledger, ...earns], spends);

  // Only days a solved level could have been solved on. A door counts as its
  // level, but only once open: a locked one must not tell which that is.
  const days = Object.entries(body.daySolves).flatMap(([day, ids]) =>
    ids.flatMap((sentId) => {
      if ((doorNo(sentId) ?? 0) > opened) return [];
      const { id = "", added = "" } = byId.get(levelIdOf(sentId)) ?? {};
      return solved.has(id) && added <= day && day <= today
        ? [{ day, id }]
        : [];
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
      JSON.stringify(body.hearts.filter((id) => byId.has(id))),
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
