import {
  cookieName,
  json,
  NO_STORE,
  randomToken,
  readCookie,
  setCookie,
  sha256,
  TOKEN,
} from "./api.ts";

// Sessions. The cookie holds a random token; D1 keeps only its SHA-256, so a
// leaked database gives no working session. Tokens are never logged or
// returned in a body.

const COOKIE = "bf_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
// Expired rows deleted per renewal, so each purge stays small.
const PURGE_MAX = 100;
export const RECENT_MS = 10 * 60 * 1000;

export type Player = {
  id: string;
  nickname: string;
  avatar: string;
  hidden: number;
  theme: string | null;
  /** When this session began; renewing it changes nothing here. */
  signed_in_at: number;
};

/**
 * Whether the player has just signed in. Asked before a way to sign in is
 * added or removed: a stolen session cookie alone is not enough for that.
 */
export const isRecent = (player: Player) =>
  Date.now() - player.signed_in_at < RECENT_MS;

const readToken = (request: Request, env: Env): string | undefined => {
  const value = readCookie(request, cookieName(env, COOKIE));
  return value && TOKEN.test(value) ? value : undefined;
};

const sessionCookie = (env: Env, token: string) =>
  setCookie(env, COOKIE, token, SESSION_SECONDS);

// Sessions renewed while serving a request: `fetch` (index.ts) re-sends the
// cookie, unless the response sets one itself.
const renewals = new WeakMap<Request, string>();
export const renewalCookie = (request: Request) => renewals.get(request);

/**
 * The player of a live session, or null. Sliding: the 30 days count from the
 * last visit, with at most one write a day.
 */
export async function sessionPlayer(
  request: Request,
  env: Env,
): Promise<Player | null> {
  const token = readToken(request, env);
  if (!token) return null;
  const hash = await sha256(token);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT p.id, p.nickname, p.avatar, p.hidden, p.theme,
       s.signed_in_at, s.expires_at
     FROM sessions s JOIN players p ON p.id = s.player_id
     WHERE s.id_hash = ? AND s.expires_at > ?`,
  )
    .bind(hash, now)
    .first<Player & { expires_at: number }>();
  if (!row) return null;
  const { expires_at, ...player } = row;
  const fresh = now + SESSION_SECONDS * 1000;
  if (expires_at < fresh - DAY_MS) {
    // Guarded: two requests at once write and re-send it once.
    const [renewed] = await env.DB.batch([
      env.DB.prepare(
        "UPDATE sessions SET expires_at = ? WHERE id_hash = ? AND expires_at < ?",
      ).bind(fresh, hash, fresh - DAY_MS),
      env.DB.prepare(
        `DELETE FROM sessions WHERE id_hash IN
         (SELECT id_hash FROM sessions WHERE expires_at <= ? LIMIT ?)`,
      ).bind(now, PURGE_MAX),
    ]);
    if (renewed?.meta.changes === 1) {
      renewals.set(request, sessionCookie(env, token));
    }
  }
  return player;
}

/** The `id_hash` of this browser's session; undefined without a cookie. */
export async function sessionHash(request: Request, env: Env) {
  const token = readToken(request, env);
  return token && sha256(token);
}

/** The `Set-Cookie` value that takes the session out of the browser. */
export const endedCookie = (env: Env) => setCookie(env, COOKIE, "", 0);

const endSession = async (request: Request, env: Env) => {
  const hash = await sessionHash(request, env);
  if (!hash) return;
  await env.DB.prepare("DELETE FROM sessions WHERE id_hash = ?")
    .bind(hash)
    .run();
};

/** What a player has just signed in with. */
type Way = { passkey: string } | { provider: string; userId: string };

/**
 * A new session in place of this browser's old one; its `Set-Cookie` value, or
 * null when the way in is not the player's any more.
 */
export async function startSession(
  request: Request,
  env: Env,
  playerId: string,
  way: Way,
): Promise<string | null> {
  const [row, keys] =
    "passkey" in way
      ? ["passkeys WHERE id = ?5", [way.passkey]]
      : [
          "oauth_identities WHERE provider = ?5 AND provider_user_id = ?6",
          [way.provider, way.userId],
        ];
  const token = randomToken();
  const now = Date.now();
  // The way is part of the insert: removing it ends the sessions there are, so
  // none may start from it after that.
  const { meta } = await env.DB.prepare(
    `INSERT INTO sessions (id_hash, player_id, expires_at, signed_in_at)
     SELECT ?1, ?2, ?3, ?4
     WHERE EXISTS (SELECT 1 FROM ${row} AND player_id = ?2)`,
  )
    .bind(
      await sha256(token),
      playerId,
      now + SESSION_SECONDS * 1000,
      now,
      ...keys,
    )
    .run();
  if (meta.changes !== 1) return null;
  await endSession(request, env);
  return sessionCookie(env, token);
}

/** `POST /api/auth/logout` */
export async function logout(request: Request, env: Env): Promise<Response> {
  await endSession(request, env);
  return json({ ok: true }, 200, {
    ...NO_STORE,
    "Set-Cookie": endedCookie(env),
  });
}

/** `GET /api/me` */
export function me({ player }: { player: Player }): Response {
  const { id, nickname, avatar, hidden, theme } = player;
  return json(
    { id, nickname, avatar, hidden: hidden === 1, theme },
    200,
    NO_STORE,
  );
}
