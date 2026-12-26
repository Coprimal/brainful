import { z } from "zod";

// Helpers shared by the API routes.

/** Whether a URL is on the local development site. */
export function isLocalSite(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  return protocol === "http:" && hostname === "localhost";
}

/** The largest body a route reads, unless it says otherwise. */
export const MAX_BODY_BYTES = 16 * 1024;

export const NO_STORE = { "Cache-Control": "private, no-store" };

// Every /api/* response goes through here, except the sign-in redirects.
export const json = (
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response =>
  Response.json(body, {
    status,
    headers: {
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });

export const notFound = () => json({ error: "not-found" }, 404);

/** A known path with the wrong method: 405 (with `Allow`), not 404. */
export const wrongMethod = (allow: string) =>
  json({ error: "method-not-allowed" }, 405, { Allow: allow });

/**
 * Every non-GET /api/* request needs `Origin === APP_ORIGIN` (403) and a JSON
 * content type (415): another site can neither post here nor sign this
 * browser in or out. Null: let through.
 */
export function crossSite(
  request: Request,
  env: Pick<Env, "APP_ORIGIN">,
): Response | null {
  if (request.headers.get("Origin") !== env.APP_ORIGIN) {
    return json({ error: "forbidden" }, 403);
  }
  const type = request.headers.get("Content-Type") ?? "";
  if (type.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return json({ error: "unsupported-media-type" }, 415);
  }
  return null;
}

/**
 * The parsed JSON body; undefined when it is over `max` bytes, not UTF-8 or
 * not JSON.
 */
export async function readBody(
  request: Request,
  max = MAX_BODY_BYTES,
): Promise<unknown> {
  if (Number(request.headers.get("Content-Length") ?? 0) > max) return;
  if (!request.body) return;
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  const reader = request.body.getReader();
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return;
  }
}

/** The body as `schema` reads it, or null when it does not fit. */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const parsed = schema.safeParse(await readBody(request));
  return parsed.success ? parsed.data : null;
}

/** How long "How to play" was open in a play: its clock stood meanwhile. */
export const GuideMs = z.int().min(0).default(0);

export const badRequest = () => json({ error: "bad-request" }, 400);

/**
 * Who a rate limit counts: the IPv4 address, or the /64 of an IPv6 one, which
 * one user has all of.
 */
export function clientKey(request: Request): string {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const head = (ip.split("::")[0] ?? "").split(":");
  return [...head, "0", "0", "0", "0"].slice(0, 4).join(":");
}

/** Never a message that may quote what was parsed (a provider's token). */
export function logError(e: unknown): void {
  const { name, message } = e instanceof Error ? e : new Error("not an Error");
  console.error(name === "SyntaxError" ? name : `${name}: ${message}`);
}

/**
 * The value of one cookie, or undefined. Only spaces and tabs are trimmed: a
 * name after any other blank is not the browser's `__Host-` cookie, and
 * another subdomain may have set it.
 */
export function readCookie(request: Request, name: string): string | undefined {
  const trim = (s: string) => s.replace(/^[ \t]+|[ \t]+$/g, "");
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && trim(part.slice(0, at)) === name) {
      return trim(part.slice(at + 1));
    }
  }
  return undefined;
}

// Safari drops Secure cookies on http://localhost, so plain http (local only)
// gets a plain name; everything else gets the strict `__Host-` form.
const isHttp = (env: Pick<Env, "APP_ORIGIN">) =>
  env.APP_ORIGIN.startsWith("http://");

// Browsers share cookies between the ports of localhost, so a dev server on
// another port than 5173 ends its names with `_<port>`.
export function cookieName(env: Pick<Env, "APP_ORIGIN">, name: string) {
  if (!isHttp(env)) return `__Host-${name}`;
  const { port } = new URL(env.APP_ORIGIN);
  return port && port !== "5173" ? `${name}_${port}` : name;
}

/** An HttpOnly `Set-Cookie` value; `maxAge` 0 deletes the cookie. */
export const setCookie = (
  env: Pick<Env, "APP_ORIGIN">,
  name: string,
  value: string,
  maxAge: number, // seconds
  sameSite: "Lax" | "Strict" = "Lax",
) =>
  `${cookieName(env, name)}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=${sameSite}${isHttp(env) ? "" : "; Secure"}`;

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

/** 32 random bytes in base64url: 43 characters. */
export const randomToken = () =>
  base64url(crypto.getRandomValues(new Uint8Array(32)));
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** SHA-256 of a UTF-8 string, in base64url (43 characters). */
export const sha256 = async (text: string) =>
  base64url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  );
