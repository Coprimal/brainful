import { DELETED_OWNER } from "../core/creation.ts";
import { json, logError, NO_STORE } from "./api.ts";
import { dropCached } from "./pictures.ts";
import type { Call } from "./play.ts";
import { endedCookie, isRecent, RECENT_MS, sessionHash } from "./session.ts";
import { refuse } from "./ways.ts";

// The end of an account: at once and for good. Published levels stay playable
// and removed ones stay on record, both without their author.

/**
 * Where a player's rows simply go. The other tables with a `player_id` have
 * their own statement below: `creations`, `pictures` and `sessions`. A test
 * reads the schema and fails when a table is in neither.
 */
const TABLES = [
  "attempts",
  "solves",
  "day_solves",
  "daily_times",
  "ledger",
  "favorites",
  "fails",
  "creation_plays",
  "creation_reports",
  "oauth_identities",
  "passkeys",
  "passkey_challenges",
  "iq_tests",
];

/** Drafts and what the author took down: nobody else can see those. */
const UNSEEN = "status NOT IN ('published', 'removed')";

/** `DELETE /api/me` → `{ ok: true }`, with the session's cookie gone. */
export async function deleteAccount({ request, env, player }: Call) {
  if (!isRecent(player)) return refuse("sign-in-again", 403);
  const now = Date.now();
  const hash = (await sessionHash(request, env)) ?? "";
  // One transaction, and this session is part of each statement: ended
  // meanwhile, on another device, it deletes nothing.
  const run = (sql: string) =>
    env.DB.prepare(
      `${sql} AND EXISTS (SELECT 1 FROM sessions
         WHERE id_hash = ?2 AND player_id = ?1
           AND expires_at > ?3 AND signed_in_at > ?4)`,
    ).bind(player.id, hash, now, now - RECENT_MS);
  const ofUnseen = (table: string) =>
    run(`DELETE FROM ${table} WHERE creation_id IN
      (SELECT id FROM creations WHERE player_id = ?1 AND ${UNSEEN})`);
  const [picture, gone] = await env.DB.batch<{ id: string }>([
    // Read here: one may have come in since the request began.
    env.DB.prepare("SELECT id FROM pictures WHERE player_id = ?").bind(
      player.id,
    ),
    run("DELETE FROM players WHERE id = ?1"),
    run("DELETE FROM pictures WHERE player_id = ?1"),
    ofUnseen("creation_plays"),
    ofUnseen("creation_reports"),
    run(`DELETE FROM creations WHERE player_id = ?1 AND ${UNSEEN}`),
    run(
      `UPDATE creations SET player_id = '${DELETED_OWNER}' WHERE player_id = ?1`,
    ),
    // Names no player, only the test: gone before the tests are.
    run(`DELETE FROM iq_puzzles WHERE test_id IN
      (SELECT id FROM iq_tests WHERE player_id = ?1)`),
    ...TABLES.map((table) => run(`DELETE FROM ${table} WHERE player_id = ?1`)),
    // Last: the others look at this session.
    env.DB.prepare(
      `DELETE FROM sessions WHERE player_id = ?1
         AND NOT EXISTS (SELECT 1 FROM players WHERE id = ?1)`,
    ).bind(player.id),
  ]);
  if (gone?.meta.changes !== 1) return refuse("no-session", 401);
  const [own] = picture?.results ?? [];
  // The account is gone, whatever becomes of the copy: it ends in an hour.
  if (own) await dropCached(request, own.id).catch(logError);
  return json({ ok: true }, 200, {
    ...NO_STORE,
    "Set-Cookie": endedCookie(env),
  });
}
