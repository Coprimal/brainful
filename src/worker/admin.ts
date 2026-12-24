import {
  clientKey,
  cookieName,
  isLocalSite,
  json,
  NO_STORE,
  readBody,
  readCookie,
  setCookie,
} from "./api.ts";

// Admin mode: one password, the ADMIN_PASSWORD secret (never in the repo). A
// right password sets a signed cookie, so nothing is stored; a new password
// ends every admin session. Admin-only routes call `isAdmin` first.

type AdminEnv = Pick<Env, "APP_ORIGIN" | "ADMIN_LOGINS"> & {
  /** Missing until the owner sets it. */
  ADMIN_PASSWORD?: string;
  /** Set by `pnpm dev` only. */
  DEV_ADMIN?: string;
};

/** A shorter password leaves admin mode off. */
export const MIN_PASSWORD = 12;
const MAX_AGE = 30 * 24 * 60 * 60; // seconds
const MAX_BODY = 1024;

const COOKIE = "bf_admin";

const password = (env: AdminEnv): string | undefined =>
  (env.ADMIN_PASSWORD?.length ?? 0) >= MIN_PASSWORD
    ? env.ADMIN_PASSWORD
    : undefined;

/** HMAC-SHA-256 of `text` as hex, keyed with `secret` (not empty). */
async function sign(secret: string, text: string): Promise<string> {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, bytes.encode(text));
  return Array.from(new Uint8Array(mac), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** Compares in the same time wherever the strings differ. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const adminCookie = (env: AdminEnv, value: string, maxAge: number) =>
  setCookie(env, COOKIE, value, maxAge, "Strict");

/** The local development site: always in admin mode, without a password. */
export const localAdmin = (request: Request, env: AdminEnv): boolean =>
  env.DEV_ADMIN === "1" &&
  isLocalSite(env.APP_ORIGIN) &&
  isLocalSite(request.url);

/** Whether the request carries a valid, unexpired admin cookie, or is local. */
export async function isAdmin(
  request: Request,
  env: AdminEnv,
): Promise<boolean> {
  if (localAdmin(request, env)) return true;
  const secret = password(env);
  if (secret === undefined) return false;
  const value = readCookie(request, cookieName(env, COOKIE));
  const m = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(value ?? "");
  if (!m || Number(m[1]) * 1000 <= Date.now()) return false;
  return same(m[2], await sign(secret, `admin.${m[1]}`));
}

async function login(request: Request, env: AdminEnv): Promise<Response> {
  const secret = password(env);
  if (secret === undefined) return json({ error: "off" }, 404);
  if (!(await env.ADMIN_LOGINS.limit({ key: clientKey(request) })).success) {
    return json({ error: "too-many" }, 429);
  }
  // Not JSON or too long: a wrong password.
  const body = (await readBody(request, MAX_BODY)) as
    | { password?: unknown }
    | null
    | undefined;
  const given = body?.password;
  if (
    typeof given !== "string" ||
    given === "" ||
    !same(await sign(given, "login"), await sign(secret, "login"))
  ) {
    return json({ error: "wrong-password" }, 401);
  }
  const until = Math.floor(Date.now() / 1000) + MAX_AGE;
  const value = `${until}.${await sign(secret, `admin.${until}`)}`;
  return json({ admin: true }, 200, {
    ...NO_STORE,
    "Set-Cookie": adminCookie(env, value, MAX_AGE),
  });
}

/**
 * /api/admin*: status, login, logout; undefined for any other route. The
 * router has already refused requests from another site.
 */
export async function adminRoute(
  request: Request,
  env: AdminEnv,
): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/admin" && request.method === "GET") {
    if (localAdmin(request, env)) {
      return json({ on: true, admin: true, local: true }, 200, NO_STORE);
    }
    const on = password(env) !== undefined;
    return json({ on, admin: await isAdmin(request, env) }, 200, NO_STORE);
  }
  if (request.method !== "POST") return undefined;
  if (pathname !== "/api/admin/login" && pathname !== "/api/admin/logout") {
    return undefined;
  }
  if (pathname === "/api/admin/login") return login(request, env);
  return json({ admin: false }, 200, { "Set-Cookie": adminCookie(env, "", 0) });
}
