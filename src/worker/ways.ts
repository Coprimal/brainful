import { json, NO_STORE } from "./api.ts";
import { devLoginOn } from "./auth.ts";
import type { Call } from "./play.ts";
import { isRecent, sessionHash } from "./session.ts";

// The ways to sign in to an account: its identities and its passkeys.

export const answer = (body: unknown, status = 200) =>
  json(body, status, NO_STORE);
export const refuse = (error: string, status: number) =>
  answer({ error }, status);

/** `GET /api/ways` → `{ identities, passkeys, recent }`, oldest first */
export async function listWays({ env, player }: Call) {
  // Only the provider: whose account it is there never leaves the server.
  const [identities, passkeys] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare(
      `SELECT provider FROM oauth_identities
       WHERE player_id = ? ORDER BY created_at, rowid`,
    ).bind(player.id),
    env.DB.prepare(
      `SELECT id, name, created_at AS createdAt FROM passkeys
       WHERE player_id = ? ORDER BY created_at, rowid`,
    ).bind(player.id),
  ]);
  return answer({
    identities: identities?.results
      .map(({ provider }) => provider)
      .filter((provider) => provider !== "dev" || devLoginOn(env)),
    passkeys: passkeys?.results,
    recent: isRecent(player),
  });
}

/** Where each kind of way is kept, and the column the path names it by. */
const KEYS = { passkeys: "id", oauth_identities: "provider" } as const;

/**
 * Takes away the way `call.id` names, and with it the player's other sessions
 * and open challenges: one of them may have come in that way. The last way
 * always stays.
 */
export async function removeWay(call: Call, table: keyof typeof KEYS) {
  const { request, env, player, id } = call;
  if (!isRecent(player)) return refuse("sign-in-again", 403);
  const own = `FROM ${table} WHERE player_id = ?1 AND ${KEYS[table]} = ?2`;
  const others = `(SELECT count(*) FROM oauth_identities WHERE player_id = ?1)
    + (SELECT count(*) FROM passkeys WHERE player_id = ?1) > 1`;
  // One transaction, and the condition is part of each statement: two requests
  // at once cannot take the last two ways. The way goes last, while the others
  // can still see it.
  const [, , removed, left] = await env.DB.batch([
    env.DB.prepare(
      `DELETE FROM sessions WHERE player_id = ?1 AND id_hash <> ?3
         AND EXISTS (SELECT 1 ${own}) AND ${others}`,
    ).bind(player.id, id, (await sessionHash(request, env)) ?? ""),
    env.DB.prepare(
      `DELETE FROM passkey_challenges WHERE player_id = ?1
         AND EXISTS (SELECT 1 ${own}) AND ${others}`,
    ).bind(player.id, id),
    env.DB.prepare(`DELETE ${own} AND ${others}`).bind(player.id, id),
    env.DB.prepare(`SELECT 1 ${own}`).bind(player.id, id),
  ]);
  if (removed?.meta.changes === 1) return answer({ ok: true });
  return left?.results.length
    ? refuse("last-way", 409)
    : refuse("not-found", 404);
}

/** `DELETE /api/links/:provider` */
export const unlink = (call: Call) =>
  call.id === "dev" && !devLoginOn(call.env)
    ? refuse("not-found", 404)
    : removeWay(call, "oauth_identities");
