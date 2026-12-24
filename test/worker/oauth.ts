import { expect, vi } from "vitest";
import { cookieOf, get, post } from "./helpers.ts";

// Google and GitHub as the worker's `fetch` sees them, and the browser's way
// there. A test file that uses `provider` undoes its globals after each test.

export const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";

/** An id token as Google sends it; its signature is never read. */
export const idToken = (claims: Record<string, unknown>) =>
  `e30.${btoa(
    JSON.stringify({
      iss: "https://accounts.google.com",
      aud: "test-google-id",
      exp: Date.now() / 1000 + 600,
      ...claims,
    }),
  )}.x`;

export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status });

type Answers = Partial<
  Record<string, (init?: RequestInit) => Response | Promise<Response>>
>;

/** Stands in for the providers; answers by URL. */
export function provider(answers: Answers) {
  const mock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const answer = answers[String(url)];
    if (!answer) throw new Error(`unexpected call: ${url}`);
    return answer(init);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

const opened = (res: Response, url: string | null) => {
  const to = new URL(url ?? "");
  const state = to.searchParams.get("state") ?? "";
  return { res, to, state, cookie: cookieOf(res, "bf_oauth") ?? "" };
};

/** Starts a sign-in: its cookie, and where the provider was opened. */
export async function begin(name: string) {
  const res = await get(`/api/auth/${name}/start`);
  expect(res.status).toBe(302);
  return opened(res, res.headers.get("Location"));
}

/** The same for linking to the player of this session. */
export async function beginLink(session: string, name = "google") {
  const res = await post(`/api/links/${name}`, {}, session);
  expect(res.status).toBe(200);
  return opened(res, ((await res.json()) as { url: string }).url);
}
