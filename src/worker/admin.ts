import { json } from "./api.ts";

// Admin mode: one password, the ADMIN_PASSWORD secret (never in the repo). A
// right password sets a signed cookie, so nothing is stored; a new password
// ends every admin session. Admin-only routes call `isAdmin` first.

type AdminEnv = Pick<Env, "APP_ORIGIN" | "ADMIN_LOGINS"> & {
  /** Missing until the owner sets it. */
  ADMIN_PASSWORD?: string;
};

/** A shorter password leaves admin mode off. */
export const MIN_PASSWORD = 12;
const MAX_AGE = 30 * 24 * 60 * 60; // seconds
const MAX_BODY = 1024;

const NO_STORE = { "Cache-Control": "no-store" };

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

const isHttps = (env: AdminEnv) => env.APP_ORIGIN.startsWith("https://");
const cookieName = (env: AdminEnv) =>
  isHttps(env) ? "__Host-bf_admin" : "bf_admin";

const setCookie = (env: AdminEnv, value: string, maxAge: number) =>
  `${cookieName(env)}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${isHttps(env) ? "; Secure" : ""}`;

/** Whether the request carries a valid, unexpired admin cookie. */
export async function isAdmin(
  request: Request,
  env: AdminEnv,
): Promise<boolean> {
  const secret = password(env);
  if (secret === undefined) return false;
  const prefix = `${cookieName(env)}=`;
  const value = (request.headers.get("Cookie") ?? "")
    .split("; ")
    .find((c) => c.startsWith(prefix))
    ?.slice(prefix.length);
  const m = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(value ?? "");
  if (!m || Number(m[1]) * 1000 <= Date.now()) return false;
  return same(m[2], await sign(secret, `admin.${m[1]}`));
}

async function login(request: Request, env: AdminEnv): Promise<Response> {
  const secret = password(env);
  if (secret === undefined) return json({ error: "off" }, 404);
  const key = request.headers.get("CF-Connecting-IP") ?? "local";
  if (!(await env.ADMIN_LOGINS.limit({ key })).success) {
    return json({ error: "too-many" }, 429);
  }
  const text = await request.text();
  let given: unknown;
  try {
    if (text.length <= MAX_BODY) given = JSON.parse(text).password;
  } catch {
    // Not JSON: a wrong password.
  }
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
    "Set-Cookie": setCookie(env, value, MAX_AGE),
  });
}

/** /api/admin*: status, login, logout; undefined for any other route. */
export async function adminRoute(
  request: Request,
  env: AdminEnv,
): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/admin" && request.method === "GET") {
    const on = password(env) !== undefined;
    return json({ on, admin: await isAdmin(request, env) }, 200, NO_STORE);
  }
  if (request.method !== "POST") return undefined;
  if (pathname !== "/api/admin/login" && pathname !== "/api/admin/logout") {
    return undefined;
  }
  // Another site can neither log this browser in nor out.
  if (request.headers.get("Origin") !== env.APP_ORIGIN) {
    return json({ error: "forbidden" }, 403);
  }
  if (pathname === "/api/admin/login") return login(request, env);
  return json({ admin: false }, 200, { "Set-Cookie": setCookie(env, "", 0) });
}
