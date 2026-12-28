import order from "../core/door-order.json";
import { doorNo, doorsOpened, GUEST_DOORS } from "../core/doors.ts";
import type { Level } from "../core/level.ts";
import { json, NO_STORE } from "./api.ts";
import { handMade, levelOf as publishedLevel } from "./catalogue.ts";
import { ownsType } from "./economy.ts";
import { sessionPlayer } from "./session.ts";

// The doors. Which level is behind one is known here only: until it is solved,
// no answer, error or stored row of a door names that level.

const answer = (body: unknown, status = 200) => json(body, status, NO_STORE);

/** The id of the level behind a door, or the id itself: never to be answered. */
export function levelIdOf(id: string): string {
  const no = doorNo(id);
  return no === null ? id : (order[no - 1] ?? "");
}

/** The hand-made level a player means by `id`: a door's or its own. */
export const levelOf = (id: string): Level | undefined =>
  handMade(levelIdOf(id));

/** The published level a player means by `id`: a door's or its own. */
export const playedLevel = (env: Env, id: string): Promise<Level | undefined> =>
  publishedLevel(env, levelIdOf(id));

/** How many doors the player has opened; they may play one more. */
export async function openedDoors(env: Env, playerId: string): Promise<number> {
  const { results } = await env.DB.prepare(
    "SELECT level_id FROM solves WHERE player_id = ? AND level_id GLOB 'door-*'",
  )
    .bind(playerId)
    .all<{ level_id: string }>();
  const solves = Object.fromEntries(results.map((r) => [r.level_id, true]));
  return doorsOpened(solves);
}

/**
 * `playedLevel`, but undefined for a door that is still locked, and for a level
 * of a puzzle type that the player has not bought.
 */
export async function playableLevel(env: Env, playerId: string, id: string) {
  const level = await playedLevel(env, id);
  const no = doorNo(id);
  if (!level) return undefined;
  if (no === null) {
    return (await ownsType(env, playerId, level.type)) ? level : undefined;
  }
  return no <= (await openedDoors(env, playerId)) + 1 ? level : undefined;
}

/**
 * `GET /api/doors/:n` → `{ no, total, level: { type, data, prompt?, timeLimit? } }`.
 * 404: no such door. 401: a guest past the doors of guests. 403: still locked;
 * a guest's own doors are locked by the page, as only the browser knows them.
 */
export async function getDoor(
  request: Request,
  env: Env,
  n: string,
): Promise<Response> {
  const id = `door-${n}`; // `n` is any text
  const no = doorNo(id);
  const level = levelOf(id);
  if (no === null || !level) return answer({ error: "not-found" }, 404);
  const player = await sessionPlayer(request, env);
  if (!player && no > GUEST_DOORS) return answer({ error: "no-session" }, 401);
  if (player && no > (await openedDoors(env, player.id)) + 1) {
    return answer({ error: "locked" }, 403);
  }
  // Field by field: the id, number, difficulty and credit name the level.
  const { type, data, prompt, timeLimit } = level;
  return answer({
    no,
    total: order.length,
    level: { type, data, prompt, timeLimit },
  });
}
