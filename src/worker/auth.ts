import { cleanNickname, randomNickname } from "../core/nickname.ts";
import {
  cookieName,
  json,
  logError,
  NO_STORE,
  notFound,
  randomToken,
  readBody,
  readCookie,
  setCookie,
  sha256,
  TOKEN,
} from "./api.ts";
import { startSession } from "./session.ts";

// Sign-in with Google or GitHub: the OAuth code flow with state and PKCE, in
// plain fetch. Only the provider's user id is read; its tokens are dropped.

const COOKIE = "bf_oauth";
const COOKIE_SECONDS = 10 * 60;
const TIMEOUT_MS = 10_000;

type Credentials = { id: string; secret: string };

type Provider = {
  authorizeUrl: string;
  tokenUrl: string;
  params: Record<string, string>;
  credentials(env: Env): { id?: string; secret?: string };
  /** The user's id from the token response, or null when it is not valid. */
  userId(token: Record<string, unknown>, client: Credentials): MaybeId;
};
type MaybeId = Promise<string | null> | string | null;

const PROVIDERS: Record<string, Provider> = {
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    params: { scope: "openid", prompt: "select_account" },
    credentials: (env) => ({
      id: env.GOOGLE_CLIENT_ID,
      secret: env.GOOGLE_CLIENT_SECRET,
    }),
    // Straight from Google over TLS, so the signature needs no check.
    userId(token, client) {
      const claims = jwtClaims(token.id_token);
      const ok =
        (claims?.iss === "https://accounts.google.com" ||
          claims?.iss === "accounts.google.com") &&
        claims.aud === client.id &&
        typeof claims.exp === "number" &&
        claims.exp * 1000 > Date.now();
      return ok && typeof claims.sub === "string" && claims.sub !== ""
        ? claims.sub
        : null;
    },
  },
  github: {
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    params: { prompt: "select_account" }, // no scope: public data only
    credentials: (env) => ({
      id: env.GITHUB_CLIENT_ID,
      secret: env.GITHUB_CLIENT_SECRET,
    }),
    async userId(token) {
      if (typeof token.access_token !== "string") return null;
      const res = await fetch("https://api.github.com/user", {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token.access_token}`,
          "User-Agent": "Brainful", // GitHub refuses requests without one
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const { id } = (await res.json()) as { id?: unknown };
      return Number.isSafeInteger(id) ? String(id) : null;
    },
  },
};

/** A JWT's payload, unverified; null when it is not one. */
function jwtClaims(jwt: unknown): Record<string, unknown> | null {
  if (typeof jwt !== "string") return null;
  try {
    const part = (jwt.split(".")[1] ?? "")
      .replaceAll("-", "+")
      .replaceAll("_", "/");
    const claims = JSON.parse(atob(part));
    return typeof claims === "object" ? claims : null;
  } catch {
    return null;
  }
}

/** The provider and its credentials; null when unknown or not set up. */
function setUp(env: Env, name: string) {
  const provider = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : undefined;
  const { id, secret } = provider?.credentials(env) ?? {};
  return provider && id && secret ? { provider, client: { id, secret } } : null;
}

// Never the request's own host: only this address is registered.
const redirectUri = (env: Env, name: string) =>
  `${env.APP_ORIGIN}/api/auth/${name}/callback`;

function redirect(location: string, cookies: string[]): Response {
  const res = new Response(null, {
    status: 302,
    headers: { Location: location, ...NO_STORE },
  });
  for (const cookie of cookies) res.headers.append("Set-Cookie", cookie);
  return res;
}

/** `GET /api/auth/:provider/start` */
export async function start(env: Env, name: string): Promise<Response> {
  const found = setUp(env, name);
  if (!found) return notFound();
  const state = randomToken();
  const verifier = randomToken();
  const url = new URL(found.provider.authorizeUrl);
  url.search = new URLSearchParams({
    ...found.provider.params,
    response_type: "code",
    client_id: found.client.id,
    redirect_uri: redirectUri(env, name),
    state,
    code_challenge: await sha256(verifier),
    code_challenge_method: "S256",
  }).toString();
  // The provider's name too, so one provider's answer never completes the
  // sign-in started with the other.
  const value = `${name}.${state}.${verifier}`;
  return redirect(url.href, [setCookie(env, COOKIE, value, COOKIE_SECONDS)]);
}

/** `GET /api/auth/:provider/callback`: always ends on Home. */
export async function callback(
  request: Request,
  env: Env,
  name: string,
): Promise<Response> {
  const found = setUp(env, name);
  if (!found) return notFound();
  const home = (query: string, ...cookies: string[]) =>
    redirect(`${env.APP_ORIGIN}/${query}`, cookies);

  const query = new URL(request.url).searchParams;
  const cookie = readCookie(request, cookieName(env, COOKIE)) ?? "";
  const [startedWith, state = "", verifier = ""] = cookie.split(".");
  if (
    startedWith !== name ||
    !TOKEN.test(state) ||
    !TOKEN.test(verifier) ||
    query.get("state") !== state
  ) {
    return home("?signIn=failed"); // not this sign-in: it may still finish
  }
  const used = setCookie(env, COOKIE, "", 0); // one try per start
  if (query.get("error") === "access_denied") return home("", used);
  const code = query.get("code");
  if (!code) return home("?signIn=failed", used);

  try {
    const userId = await exchange(env, name, found, code, verifier);
    if (userId) {
      const player = await playerOf(env, name, userId);
      const session = await startSession(request, env, player);
      return home("?signedIn=1", used, session);
    }
  } catch (e) {
    // The provider or D1 failed: the player still lands on Home.
    logError(e);
  }
  return home("?signIn=failed", used);
}

/** Swaps the code for tokens; the user's id, or null when refused. */
async function exchange(
  env: Env,
  name: string,
  { provider, client }: { provider: Provider; client: Credentials },
  code: string,
  verifier: string,
): Promise<string | null> {
  const res = await fetch(provider.tokenUrl, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.id,
      client_secret: client.secret,
      redirect_uri: redirectUri(env, name),
      code,
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // GitHub answers a bad code with 200 and an `error`: no token, no user.
  if (!res.ok) return null;
  return provider.userId((await res.json()) ?? {}, client);
}

/** The player of an identity, made on its first sign-in. */
async function playerOf(
  env: Env,
  provider: string,
  userId: string,
): Promise<string> {
  const id = crypto.randomUUID();
  const now = Date.now();
  // One transaction: two first sign-ins at once make one player.
  const results = await env.DB.batch<{ player_id: string }>([
    env.DB.prepare(
      `INSERT OR IGNORE INTO oauth_identities
       (provider, provider_user_id, player_id, created_at) VALUES (?, ?, ?, ?)`,
    ).bind(provider, userId, id, now),
    env.DB.prepare(
      `INSERT INTO players (id, nickname, created_at)
       SELECT ?1, ?2, ?3
       WHERE EXISTS (SELECT 1 FROM oauth_identities
         WHERE provider = ?4 AND provider_user_id = ?5 AND player_id = ?1)`,
    ).bind(id, randomNickname(), now, provider, userId),
    env.DB.prepare(
      `SELECT player_id FROM oauth_identities
       WHERE provider = ? AND provider_user_id = ?`,
    ).bind(provider, userId),
  ]);
  const found = results[2]?.results[0]?.player_id;
  if (!found) throw new Error("no player");
  return found;
}

/** Local only: both the development-mode var and a localhost address. */
function devLoginOn(env: Env): boolean {
  const { protocol, hostname } = new URL(env.APP_ORIGIN);
  return (
    env.DEV_LOGIN === "1" && protocol === "http:" && hostname === "localhost"
  );
}

/** `GET /api/auth/providers`: the sign-ins that are set up. */
export const providers = (env: Env) =>
  json({
    google: setUp(env, "google") !== null,
    github: setUp(env, "github") !== null,
    dev: devLoginOn(env),
  });

/** `POST /api/auth/dev` `{ name }`: signs in as a local test player. */
export async function devLogin(request: Request, env: Env): Promise<Response> {
  if (!devLoginOn(env)) return notFound();
  const body = (await readBody(request)) as { name?: unknown } | undefined;
  const name = typeof body?.name === "string" ? cleanNickname(body.name) : null;
  if (!name) return json({ error: "bad-request" }, 400);
  const player = await playerOf(env, "dev", name);
  return json({ ok: true }, 200, {
    ...NO_STORE,
    "Set-Cookie": await startSession(request, env, player),
  });
}
