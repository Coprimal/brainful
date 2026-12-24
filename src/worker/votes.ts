import { z } from "zod";
import { utcDay } from "../core/day.ts";
import { VOTES } from "../core/vote.ts";
import { badRequest, json, parseBody } from "./api.ts";
import { levels } from "./levels.ts";
import { LEFT, spend } from "./visits.ts";

const Body = z.object({
  levelId: z.string(),
  vote: z.enum(["too-hard", "too-easy"]),
});

/**
 * `POST /api/votes` `{ levelId, vote }` → `{ ok: true }`: an official level is
 * too hard or too easy for its difficulty. Guests vote too, so it only adds to
 * a total, within the statistics' budget of writes. The admin's count as well.
 */
export async function voteLevel(request: Request, env: Env): Promise<Response> {
  const body = await parseBody(request, Body);
  const level = body && levels.get(body.levelId);
  if (!level || !VOTES[level.difficulty].includes(body.vote)) {
    return badRequest();
  }
  const day = utcDay(Date.now());
  const [, added] = await env.DB.batch([
    spend(env, day, 2),
    env.DB.prepare(
      `INSERT INTO level_votes SELECT ?2, ?3, ?4, 1 WHERE ${LEFT}
       ON CONFLICT DO UPDATE SET n = n + 1`,
    ).bind(day, level.id, level.difficulty, body.vote),
  ]);
  // Never thanked for a vote that was not kept.
  return added?.meta.changes
    ? json({ ok: true })
    : json({ error: "too-many" }, 429);
}
