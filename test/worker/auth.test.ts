import type { D1Migration } from "cloudflare:test";
import { env as testEnv } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isAvatar } from "../../src/core/avatar.ts";
import { cleanNickname, randomNickname } from "../../src/core/nickname.ts";
import { readCookie, sha256 } from "../../src/worker/api.ts";
import worker from "../../src/worker/index.ts";
import {
  call,
  cookieOf,
  dev,
  get,
  idOf,
  JSON_HEADERS,
  ORIGIN,
  patch,
  post,
  signIn,
  withEnv,
} from "./helpers.ts";

const HTTPS = "https://brainful.example";

const count = async (table: string) =>
  (await testEnv.DB.prepare(`SELECT count(*) n FROM ${table}`).first<number>(
    "n",
  )) ?? 0;

/** An id token as Google sends it; its signature is never read. */
const idToken = (claims: Record<string, unknown>) =>
  `e30.${btoa(
    JSON.stringify({
      iss: "https://accounts.google.com",
      aud: "test-google-id",
      exp: Date.now() / 1000 + 600,
      ...claims,
    }),
  )}.x`;

const reply = (body: unknown, status = 200) => Response.json(body, { status });

type Answers = Partial<Record<string, () => Response>>;

/** Stands in for the providers; answers by URL. */
function provider(answers: Answers) {
  const mock = vi.fn(async (url: string | URL, _init?: RequestInit) => {
    const answer = answers[String(url)];
    if (!answer) throw new Error(`unexpected call: ${url}`);
    return answer();
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GITHUB_TOKEN = "https://github.com/login/oauth/access_token";
const GITHUB_USER = "https://api.github.com/user";

/** Starts a sign-in: its cookie, and where the provider was opened. */
async function begin(name: string) {
  const res = await get(`/api/auth/${name}/start`);
  expect(res.status).toBe(302);
  const to = new URL(res.headers.get("Location") ?? "");
  const state = to.searchParams.get("state") ?? "";
  return { res, to, state, cookie: cookieOf(res, "bf_oauth") ?? "" };
}

describe("OAuth sign-in", () => {
  it("opens the provider with state, PKCE and the app's own address", async () => {
    for (const [name, scope] of [
      ["google", "openid"],
      ["github", null],
    ] as const) {
      const { res, to, state, cookie } = await begin(name);
      expect(res.headers.get("Set-Cookie")).toMatch(
        /; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax$/,
      );
      const [, kept, verifier = ""] = cookie.split("=")[1]?.split(".") ?? [];
      expect(kept).toBe(state);
      expect(to.href).not.toContain(verifier);
      expect(Object.fromEntries(to.searchParams)).toMatchObject({
        response_type: "code",
        client_id: `test-${name}-id`,
        redirect_uri: `${ORIGIN}/api/auth/${name}/callback`,
        code_challenge: await sha256(verifier),
        code_challenge_method: "S256",
      });
      expect(to.searchParams.get("scope")).toBe(scope);
    }
  });

  it("signs in with Google, the same player every time", async () => {
    const mock = provider({
      [GOOGLE_TOKEN]: () => reply({ id_token: idToken({ sub: "g-1" }) }),
    });
    const ids: (string | undefined)[] = [];
    for (let i = 0; i < 2; i++) {
      const { state, cookie } = await begin("google");
      const res = await get(
        `/api/auth/google/callback?code=c&state=${state}`,
        cookie,
      );
      expect(res.headers.get("Location")).toBe(`${ORIGIN}/?signedIn=1`);
      expect(cookieOf(res, "bf_oauth")).toBe("bf_oauth=");
      ids.push(await idOf(cookieOf(res, "bf_session") ?? ""));
      const sent = mock.mock.lastCall?.[1]?.body as URLSearchParams;
      expect(sent.get("code_verifier")).toBe(cookie.split(".")[2]);
    }
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
  });

  it("signs in with GitHub", async () => {
    const mock = provider({
      [GITHUB_TOKEN]: () => reply({ access_token: "t" }),
      [GITHUB_USER]: () => reply({ id: 42, login: "someone" }),
    });
    const { state, cookie } = await begin("github");
    const res = await get(
      `/api/auth/github/callback?code=c&state=${state}`,
      cookie,
    );
    expect(await idOf(cookieOf(res, "bf_session") ?? "")).toBeTruthy();
    // GitHub refuses a call without a User-Agent.
    const headers = new Headers(mock.mock.lastCall?.[1]?.headers);
    expect(headers.get("User-Agent")).toBeTruthy();
    const kept = await testEnv.DB.prepare(
      "SELECT provider_user_id id FROM oauth_identities WHERE provider = 'github'",
    ).all();
    expect(kept.results).toEqual([{ id: "42" }]);
  });

  it("refuses a callback it did not start, without calling the provider", async () => {
    const mock = provider({});
    const google = await begin("google");
    const github = await begin("github");
    const before = await count("sessions");
    for (const [query, cookie] of [
      [`code=c&state=${github.state}`, google.cookie],
      [`code=c&state=${google.state}`, ""],
      ["code=c", google.cookie],
      ["code=c&state=", "bf_oauth=google.."],
      // Started with the other provider.
      [`code=c&state=${github.state}`, github.cookie],
    ]) {
      const res = await get(`/api/auth/google/callback?${query}`, cookie);
      expect(res.headers.get("Location")).toBe(`${ORIGIN}/?signIn=failed`);
      // The sign-in in progress may still finish.
      expect(res.headers.getSetCookie()).toEqual([]);
    }
    expect(mock).not.toHaveBeenCalled();
    expect(await count("sessions")).toBe(before);
  });

  it("makes no player from a bad answer of the provider", async () => {
    const before = await count("players");
    const expired = Date.now() / 1000 - 1;
    const google = [
      () => reply({ error: "invalid_grant" }, 400),
      () => reply(null),
      () => new Response("oops"),
      () => reply({ id_token: "x" }),
      () => reply({ id_token: idToken({ sub: "" }) }),
      () => reply({ id_token: idToken({ sub: "g", aud: "another-app" }) }),
      () => reply({ id_token: idToken({ sub: "g", iss: "https://evil" }) }),
      () => reply({ id_token: idToken({ sub: "g", exp: expired }) }),
    ].map((answer) => ["google", { [GOOGLE_TOKEN]: answer }] as const);
    const token = () => reply({ access_token: "t" });
    const github = [
      // GitHub's errors come with a 200.
      { [GITHUB_TOKEN]: () => reply({ error: "bad_verification_code" }) },
      { [GITHUB_TOKEN]: token, [GITHUB_USER]: () => reply({}, 401) },
      { [GITHUB_TOKEN]: token, [GITHUB_USER]: () => reply({ id: "42" }) },
    ].map((answers) => ["github", answers] as const);
    for (const [name, answers] of [...google, ...github]) {
      provider(answers);
      const { state, cookie } = await begin(name);
      const res = await get(
        `/api/auth/${name}/callback?code=c&state=${state}`,
        cookie,
      );
      expect(res.headers.get("Location")).toBe(`${ORIGIN}/?signIn=failed`);
      expect(cookieOf(res, "bf_session")).toBeUndefined();
    }
    expect(await count("players")).toBe(before);
  });

  it("lands on Home when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    provider({
      [GOOGLE_TOKEN]: () => reply({ id_token: idToken({ sub: "g-db" }) }),
    });
    const { state, cookie } = await begin("google");
    const res = await get(
      `/api/auth/google/callback?code=c&state=${state}`,
      cookie,
      withEnv({ DB: undefined }),
    );
    expect(res.headers.get("Location")).toBe(`${ORIGIN}/?signIn=failed`);
  });

  it("goes back Home when the player says no", async () => {
    const { state, cookie } = await begin("google");
    const res = await get(
      `/api/auth/google/callback?error=access_denied&state=${state}`,
      cookie,
    );
    expect(res.headers.get("Location")).toBe(`${ORIGIN}/`);
    expect(cookieOf(res, "bf_oauth")).toBe("bf_oauth=");
  });

  it("is off for an unknown provider or one without credentials", async () => {
    const off = withEnv({ GOOGLE_CLIENT_SECRET: "" });
    for (const step of ["start", "callback"]) {
      for (const [name, env] of [
        ["google", off],
        ["dev", dev],
        ["constructor", dev],
      ] as const) {
        const res = await get(`/api/auth/${name}/${step}`, "", env);
        expect(res.status).toBe(404);
      }
    }
  });
});

describe("dev login", () => {
  it("works only in development mode on localhost", async () => {
    for (const over of [
      {},
      { DEV_LOGIN: "" },
      { DEV_LOGIN: "1", APP_ORIGIN: "http://localhost.evil.example" },
    ]) {
      const env = withEnv(over);
      const res = await worker.fetch(
        new Request(`${ORIGIN}/api/auth/dev`, {
          method: "POST",
          headers: { ...JSON_HEADERS, Origin: env.APP_ORIGIN },
          body: '{"name":"Test"}',
        }),
        env,
      );
      expect(res.status).toBe(404);
    }
    const env = withEnv({ DEV_LOGIN: "1", APP_ORIGIN: HTTPS });
    const res = await worker.fetch(
      new Request(`${HTTPS}/api/auth/dev`, {
        method: "POST",
        headers: { ...JSON_HEADERS, Origin: HTTPS },
        body: '{"name":"Test"}',
      }),
      env,
    );
    expect(res.status).toBe(404);
  });

  it("gives the same name the same player, and needs a name", async () => {
    const a = await idOf(await signIn("Ann"));
    expect(await idOf(await signIn("Ann"))).toBe(a);
    expect(await idOf(await signIn("Bob"))).not.toBe(a);
    for (const body of [{}, { name: " " }, { name: 1 }, null]) {
      expect((await post("/api/auth/dev", body)).status).toBe(400);
    }
    const long = { name: "x".repeat(20_000) };
    expect((await post("/api/auth/dev", long)).status).toBe(400);
  });
});

describe("sessions", () => {
  it("sets an HttpOnly cookie and stores only the token's hash", async () => {
    const res = await post("/api/auth/dev", { name: "Hash" });
    expect(res.headers.get("Set-Cookie")).toMatch(
      /^bf_session=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax$/,
    );
    const token = cookieOf(res, "bf_session")?.split("=")[1] ?? "";
    const { results } = await testEnv.DB.prepare(
      "SELECT id_hash FROM sessions",
    ).all<{ id_hash: string }>();
    const hashes = results.map((r) => r.id_hash);
    expect(hashes).toContain(await sha256(token));
    expect(hashes).not.toContain(token);
  });

  it("uses a Secure __Host- cookie on https", async () => {
    const env = withEnv({ APP_ORIGIN: HTTPS });
    const res = await get("/api/auth/google/start", "", env);
    expect(res.headers.get("Set-Cookie")).toMatch(
      /^__Host-bf_oauth=.*; Secure$/,
    );
    // The http name is not read there.
    const cookie = await signIn("Plain");
    expect((await get("/api/me", cookie, env)).status).toBe(401);
    const strict = `__Host-${cookie}`;
    expect((await get("/api/me", strict, env)).status).toBe(200);
  });

  it("keeps a cookie of its own on another local port", async () => {
    const origin = "http://localhost:5174";
    const env = withEnv({ DEV_LOGIN: "1", APP_ORIGIN: origin });
    const res = await call(
      "/api/auth/dev",
      {
        method: "POST",
        headers: { ...JSON_HEADERS, Origin: origin },
        body: '{"name":"Port"}',
      },
      env,
    );
    const own = cookieOf(res, "bf_session_5174") ?? "";
    expect((await get("/api/me", own, env)).status).toBe(200);
    // The 5173 name is unchanged, and not read there.
    const cookie = await signIn("Port");
    expect(cookie).toMatch(/^bf_session=/);
    expect((await get("/api/me", cookie, env)).status).toBe(401);
    expect((await get("/api/me", cookie)).status).toBe(200);
  });

  it("/api/me gives the player, or 401", async () => {
    const cookie = await signIn("Me");
    const body = await (await get("/api/me", cookie)).json();
    expect(body).toEqual({
      id: expect.any(String),
      nickname: expect.stringMatching(/^\w+ \w+ \d{3}$/),
      avatar: expect.any(String),
      hidden: false,
      theme: null,
    });
    for (const bad of ["", "bf_session=", `bf_session=${"A".repeat(43)}`]) {
      expect((await get("/api/me", bad)).status).toBe(401);
    }
  });

  it("logout ends the session on the server too", async () => {
    const cookie = await signIn("Out");
    const res = await post("/api/auth/logout", {}, cookie);
    expect(res.headers.get("Set-Cookie")).toMatch(/^bf_session=; .*Max-Age=0/);
    expect((await get("/api/me", cookie)).status).toBe(401);
  });

  it("a new sign-in ends the browser's old session", async () => {
    const old = await signIn("Old");
    await post("/api/auth/dev", { name: "New" }, old);
    expect((await get("/api/me", old)).status).toBe(401);
  });

  it("expires, and renews at most once a day", async () => {
    const cookie = await signIn("Slide");
    const hash = await sha256(cookie.split("=")[1] ?? "");
    const expireIn = (ms: number) =>
      testEnv.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id_hash = ?")
        .bind(Date.now() + ms, hash)
        .run();
    const DAY = 24 * 60 * 60 * 1000;
    const sent = async () =>
      (await get("/api/me", cookie)).headers.get("Set-Cookie");

    expect(await sent()).toBeNull();
    await expireIn(28 * DAY);
    expect(await sent()).toContain(cookie);
    expect(await sent()).toBeNull();
    await expireIn(-1);
    expect((await get("/api/me", cookie)).status).toBe(401);
  });
});

describe("router guards", () => {
  it("does not read a cookie whose name only looks right", () => {
    const read = (cookie: string) =>
      readCookie(
        { headers: new Headers({ Cookie: cookie }) } as Request,
        "__Host-a",
      );
    expect(read("b=2; \t__Host-a=1 ;c=3")).toBe("1");
    expect(read("\u00a0__Host-a=1")).toBeUndefined();
  });

  it("refuses a write from another site or with a form's content type", async () => {
    const cookie = await signIn("Guard");
    const out = (headers: Record<string, string>) =>
      call("/api/auth/logout", {
        method: "POST",
        headers: { Cookie: cookie, ...headers },
        body: "{}",
      });
    const evil = { ...JSON_HEADERS, Origin: "https://evil.example" };
    expect((await out(evil)).status).toBe(403);
    expect((await out({ "Content-Type": "application/json" })).status).toBe(
      403,
    );
    const form = { Origin: ORIGIN, "Content-Type": "text/plain" };
    expect((await out(form)).status).toBe(415);
    expect((await get("/api/me", cookie)).status).toBe(200);
  });

  it("answers a wrong method with 405 and an unknown path with 404", async () => {
    const res = await post("/api/me");
    expect([res.status, res.headers.get("Allow")]).toEqual([405, "GET, PATCH"]);
    expect((await get("/api/auth/logout")).status).toBe(405);
    expect((await get("/api/nope")).status).toBe(404);
  });
});

describe("providers", () => {
  it("says which sign-ins are set up", async () => {
    const on = async (env: Env) =>
      (await get("/api/auth/providers", "", env)).json();
    expect(await on(dev)).toEqual({ google: true, github: true, dev: true });
    const off = { GOOGLE_CLIENT_ID: "", GITHUB_CLIENT_SECRET: undefined };
    expect(await on(withEnv(off))).toEqual({
      google: false,
      github: false,
      dev: false,
    });
  });
});

describe("nicknames", () => {
  it("makes names it accepts itself", () => {
    for (let i = 0; i < 50; i++) {
      const name = randomNickname();
      expect(cleanNickname(name)).toBe(name);
    }
  });

  it("trims, and refuses empty, long, hidden or reordering text", () => {
    expect(cleanNickname("  Đinh Ngọc ☀\ufe0f ")).toBe("Đinh Ngọc ☀\ufe0f");
    for (const bad of [
      "",
      "   ",
      "x".repeat(25),
      "a\nb",
      "a\u202eb",
      "a\u200bb",
      "\u3164",
      "\u2800",
      "\ufe0f",
    ]) {
      expect(cleanNickname(bad)).toBeNull();
    }
  });
});

describe("avatars", () => {
  it("gives a new player one, and stores only a known one", async () => {
    const cookie = await signIn("Avatar");
    const avatar = async () =>
      ((await (await get("/api/me", cookie)).json()) as { avatar: string })
        .avatar;
    const first = await avatar();
    expect(isAvatar(first)).toBe(true);
    for (const bad of ["", "fox", "fox-7", "unicorn-1", 1, null]) {
      expect((await patch("/api/me", { avatar: bad }, cookie)).status).toBe(
        400,
      );
    }
    expect(await avatar()).toBe(first);
    const other = first === "owl-2" ? "owl-3" : "owl-2";
    expect((await patch("/api/me", { avatar: other }, cookie)).status).toBe(
      200,
    );
    expect(await avatar()).toBe(other);
    const { me } = (await (await get("/api/progress", cookie)).json()) as {
      me: unknown;
    };
    expect(me).toMatchObject({ avatar: other });
  });

  it("gave the older players only known ones", () => {
    const { TEST_MIGRATIONS } = testEnv as unknown as {
      TEST_MIGRATIONS: D1Migration[];
    };
    const sql =
      TEST_MIGRATIONS.find((m) => m.name === "0005_avatar.sql")
        ?.queries.find((q) => q.includes("UPDATE players"))
        ?.replace(/^\s*--.*$/gm, "") ?? "";
    const animals: string[] = JSON.parse(sql.match(/\[".*?"\]/s)?.[0] ?? "[]");
    const [picks, colors] = [...sql.matchAll(/% (\d+)/g)].map((m) => +m[1]);
    expect(animals.length).toBeGreaterThan(0);
    expect(picks).toBe(animals.length);
    expect(colors).toBeGreaterThan(0);
    for (const animal of animals) {
      for (let c = 1; c <= (colors ?? 0); c++) {
        expect(isAvatar(`${animal}-${c}`)).toBe(true);
      }
    }
  });
});
