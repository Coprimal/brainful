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

export type Player = {
  id: string;
  nickname: string;
  hidden: number;
  theme: string | null;
};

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
    `SELECT p.id, p.nickname, p.hidden, p.theme, s.expires_at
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

const endSession = async (request: Request, env: Env) => {
  const token = readToken(request, env);
  if (!token) return;
  await env.DB.prepare("DELETE FROM sessions WHERE id_hash = ?")
    .bind(await sha256(token))
    .run();
};

/** A new session in place of this browser's old one; its `Set-Cookie` value. */
export async function startSession(
  request: Request,
  env: Env,
  playerId: string,
): Promise<string> {
  await endSession(request, env);
  const token = randomToken();
  await env.DB.prepare(
    "INSERT INTO sessions (id_hash, player_id, expires_at) VALUES (?, ?, ?)",
  )
    .bind(await sha256(token), playerId, Date.now() + SESSION_SECONDS * 1000)
    .run();
  return sessionCookie(env, token);
}

/** `POST /api/auth/logout` */
export async function logout(request: Request, env: Env): Promise<Response> {
  await endSession(request, env);
  return json({ ok: true }, 200, {
    ...NO_STORE,
    "Set-Cookie": setCookie(env, COOKIE, "", 0),
  });
}

/** `GET /api/me` */
export async function me(request: Request, env: Env): Promise<Response> {
  const player = await sessionPlayer(request, env);
  if (!player) return json({ error: "no-session" }, 401, NO_STORE);
  const { id, nickname, hidden, theme } = player;
  return json({ id, nickname, hidden: hidden === 1, theme }, 200, NO_STORE);
}
