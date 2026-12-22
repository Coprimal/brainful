import { describe, expect, it } from "vitest";
import { adminRoute, isAdmin } from "../../src/worker/admin.ts";
import worker from "../../src/worker/index.ts";

type AdminEnv = Parameters<typeof isAdmin>[1];

const PASSWORD = "test-only-password";
const ORIGIN = "http://localhost:5173";

const makeEnv = (over: Partial<AdminEnv> = {}): AdminEnv => ({
  APP_ORIGIN: ORIGIN as AdminEnv["APP_ORIGIN"],
  ADMIN_PASSWORD: PASSWORD,
  ADMIN_LOGINS: { limit: async () => ({ success: true }) },
  ...over,
});

const post = (path: string, body?: unknown, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/${path}`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });

const withCookie = (cookie: string) =>
  new Request(`${ORIGIN}/api/admin`, { headers: { Cookie: cookie } });

async function login(env: AdminEnv, password: unknown = PASSWORD) {
  const res = await adminRoute(post("login", { password }), env);
  if (!res) throw new Error("no route");
  return res;
}

const cookieOf = (res: Response) =>
  (res.headers.get("Set-Cookie") ?? "").split(";")[0];

describe("admin login", () => {
  it("gives a right password a cookie that isAdmin accepts", async () => {
    const env = makeEnv();
    const res = await login(env);
    expect(res.status).toBe(200);
    const set = res.headers.get("Set-Cookie") ?? "";
    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Strict");
    expect(set).not.toContain(PASSWORD);
    expect(await isAdmin(withCookie(cookieOf(res)), env)).toBe(true);
  });

  it("refuses anything but the password", async () => {
    for (const bad of ["", "wrong", `${PASSWORD} `, 1, null, [PASSWORD]]) {
      const res = await login(makeEnv(), bad);
      expect(res.status).toBe(401);
      expect(res.headers.has("Set-Cookie")).toBe(false);
    }
  });

  it("is off without a password or with a short one", async () => {
    for (const ADMIN_PASSWORD of [undefined, "", "short"]) {
      const env = makeEnv({ ADMIN_PASSWORD });
      expect((await login(env, ADMIN_PASSWORD)).status).toBe(404);
      const status = await adminRoute(withCookie("bf_admin=1.a"), env);
      expect(await status?.json()).toEqual({ on: false, admin: false });
    }
  });

  it("refuses a request from another site", async () => {
    const API_CALLS = { limit: async () => ({ success: true }) };
    const env = { ...makeEnv(), API_CALLS } as unknown as Env;
    const evil = "https://evil.example";
    const body = { password: PASSWORD };
    // The router's check, so through the whole worker.
    const into = await worker.fetch(post("login", body, evil), env);
    const out = await worker.fetch(post("logout", {}, evil), env);
    const own = await worker.fetch(post("login", body), env);
    expect([into.status, out.status, own.status]).toEqual([403, 403, 200]);
  });

  it("stops after too many tries, even with the right password", async () => {
    const env = makeEnv({
      ADMIN_LOGINS: { limit: async () => ({ success: false }) },
    });
    expect((await login(env)).status).toBe(429);
  });
});

describe("local admin", () => {
  it("needs the var, a local APP_ORIGIN and a local request", async () => {
    const check = async (over: Record<string, unknown>, url = ORIGIN) => {
      const env = makeEnv({
        ADMIN_PASSWORD: undefined,
        DEV_ADMIN: "1",
        ...over,
      } as Partial<AdminEnv>);
      const request = new Request(`${url}/api/admin`);
      const status = await (await adminRoute(request, env))?.json();
      return [await isAdmin(request, env), status];
    };
    const off = [false, { on: false, admin: false }];
    expect(await check({})).toEqual([
      true,
      { on: true, admin: true, local: true },
    ]);
    expect(await check({ DEV_ADMIN: undefined })).toEqual(off);
    for (const APP_ORIGIN of [
      "https://localhost:5173",
      "http://localhost.evil.example",
    ]) {
      expect(await check({ APP_ORIGIN })).toEqual(off);
    }
    expect(await check({}, "http://evil.example")).toEqual(off);
  });
});

describe("admin cookie", () => {
  it("fails when forged, extended, expired or after a password change", async () => {
    const env = makeEnv();
    const cookie = cookieOf(await login(env));
    const [until, mac] = cookie.slice("bf_admin=".length).split(".");
    const bad = [
      "",
      "bf_admin=",
      `bf_admin=${until}.${"0".repeat(64)}`,
      `bf_admin=${Number(until) + 1}.${mac}`,
    ];
    for (const c of bad) expect(await isAdmin(withCookie(c), env)).toBe(false);

    const changed = makeEnv({ ADMIN_PASSWORD: "another-password" });
    expect(await isAdmin(withCookie(cookie), changed)).toBe(false);

    const realNow = Date.now;
    Date.now = () => (Number(until) + 1) * 1000;
    try {
      expect(await isAdmin(withCookie(cookie), env)).toBe(false);
    } finally {
      Date.now = realNow;
    }
  });

  it("is a Secure __Host- cookie on https", async () => {
    const origin = "https://brainful.example";
    const env = makeEnv({ APP_ORIGIN: origin as AdminEnv["APP_ORIGIN"] });
    const res = await adminRoute(
      post("login", { password: PASSWORD }, origin),
      env,
    );
    expect(res?.headers.get("Set-Cookie")).toMatch(/^__Host-bf_admin=.*Secure/);
  });
});
