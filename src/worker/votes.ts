import { z } from "zod";
import { utcDay } from "../core/day.ts";
import { ANSWERS, type Answer, VOTES } from "../core/vote.ts";
import { badRequest, json, parseBody } from "./api.ts";
import { catalogue } from "./catalogue.ts";
import { counted, LEFT, spend } from "./visits.ts";

const Body = z.object({
  levelId: z.string(),
  vote: z.enum(["too-hard", "too-easy", "about-right"]),
  /** The answer to the question after a solve, not from the Feedback button. */
  solved: z.boolean().optional(),
});

const COLUMNS: Readonly<Record<Answer, string>> = {
  "too-easy": "too_easy",
  "about-right": "about_right",
  "too-hard": "too_hard",
};

/**
 * `POST /api/votes` `{ levelId, vote, solved? }` → `{ ok: true }`: an official
 * level is too hard or too easy for its difficulty, or, after a solve, for the
 * player. Guests vote too, so it only adds to a total, within the statistics'
 * budget of writes. The button also counts the admin, the question after a
 * solve does not.
 */
export async function voteLevel(request: Request, env: Env): Promise<Response> {
  const body = await parseBody(request, Body);
  const level = body && (await catalogue(env)).byId.get(body.levelId);
  if (!level) return badRequest();
  const offered: readonly Answer[] = body.solved
    ? ANSWERS
    : VOTES[level.difficulty];
  if (!offered.includes(body.vote)) return badRequest();
  if (body.solved && !(await counted(request, env))) return json({ ok: true });

  const day = utcDay(Date.now());
  const column = COLUMNS[body.vote];
  const add = body.solved
    ? env.DB.prepare(
        `INSERT INTO level_counts (level_id, difficulty, ${column})
         SELECT ?2, ?3, 1 WHERE ${LEFT}
         ON CONFLICT DO UPDATE SET ${column} = ${column} + 1`,
      ).bind(day, level.id, level.difficulty)
    : env.DB.prepare(
        `INSERT INTO level_votes SELECT ?2, ?3, ?4, 1 WHERE ${LEFT}
         ON CONFLICT DO UPDATE SET n = n + 1`,
      ).bind(day, level.id, level.difficulty, body.vote);
  const [, added] = await env.DB.batch([spend(env, day, 2), add]);
  // Never thanked for a vote that was not kept.
  return added?.meta.changes
    ? json({ ok: true })
    : json({ error: "too-many" }, 429);
}
