import { env as testEnv } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { MAX_DOC_BYTES, MAX_DRAFTS } from "../../src/core/creation.ts";
import { registry } from "../../src/core/registry.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  cookieOf,
  del,
  dev,
  get,
  idOf,
  post,
  put,
  signIn,
  withEnv,
} from "./helpers.ts";

const type = Object.entries(registry).find(([, t]) => "creatable" in t)?.[0];
const notCreatable = Object.entries(registry).find(
  ([, t]) => !("creatable" in t),
)?.[0];
const DOC = { level: { w: 5 }, solved: "RRD" };

const create = async (cookie: string, on = dev, query = "") => {
  const body = { type, title: "One", doc: DOC };
  const res = await post(`/api/creations${query}`, body, cookie, on);
  expect(res.status).toBe(200);
  return `/api/creations/${((await res.json()) as { id: string }).id}`;
};
const read = async (path: string, cookie: string, on = dev) =>
  (await get(path, cookie, on)).json();

describe("drafts", () => {
  it("are out of reach for another player and a guest", async () => {
    const owner = await signIn("Maker");
    const other = await signIn("Taker");
    const path = await create(owner);
    const save = { rev: 1, title: "Taken", doc: { level: null } };
    for (const [cookie, status] of [
      [other, 404],
      ["", 401],
    ] as const) {
      const all = [
        await get(path, cookie),
        await put(path, save, cookie),
        await post(`${path}/copy`, {}, cookie),
        await del(path, {}, cookie),
      ];
      expect(all.map((r) => r.status)).toEqual(Array(4).fill(status));
    }
    expect((await get("/api/creations")).status).toBe(401);
    expect((await post("/api/creations", { type, doc: DOC })).status).toBe(401);
    expect(await read("/api/creations", other)).toEqual({ entries: [] });
    expect(await read(path, owner)).toMatchObject({
      type,
      title: "One",
      doc: DOC,
      rev: 1,
      status: "draft",
    });
  });

  it("are never overwritten by a save based on an older rev", async () => {
    const cookie = await signIn("Two tabs");
    const path = await create(cookie);
    const save = (title: string) =>
      put(path, { rev: 1, title, doc: { level: title } }, cookie);
    expect(await (await save("First")).json()).toEqual({ rev: 2 });
    const stale = await save("Second");
    const stored = { rev: 2, title: "First", doc: { level: "First" } };
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: "stale", ...stored });
    expect(await read(path, cookie)).toMatchObject(stored);
  });

  it("are refused when the server could not keep or show them", async () => {
    const cookie = await signIn("Refused");
    expect(notCreatable).toBeDefined();
    const deep = (left: number): unknown => (left ? [deep(left - 1)] : 0);
    const long = (bytes: number) => ({
      level: "x".repeat(bytes - JSON.stringify({ level: "" }).length),
    });
    const status = async (change: object) => {
      const body = { type, title: "One", doc: DOC, ...change };
      return (await post("/api/creations", body, cookie)).status;
    };
    for (const [why, change, expected] of [
      ["100 deep", { doc: { level: deep(99) } }, 200],
      ["deeper", { doc: { level: deep(100) } }, 400],
      ["the most bytes", { doc: long(MAX_DOC_BYTES) }, 200],
      ["one more", { doc: long(MAX_DOC_BYTES + 1) }, 400],
      ["no level", { doc: { solved: "RRD" } }, 400],
      ["not creatable", { type: notCreatable }, 400],
      ["a hidden character", { title: "O\u200bne" }, 400],
    ] as const) {
      expect([why, await status(change)]).toEqual([why, expected]);
    }
  });

  it("stop at the limit, copies included", async () => {
    const cookie = await signIn("Full");
    const path = await create(cookie);
    const player = await idOf(cookie);
    const row = testEnv.DB.prepare(
      `INSERT INTO creations (id, player_id, type, doc, created_at, updated_at)
       VALUES (?, ?, 'x', '{}', 0, 0)`,
    );
    await testEnv.DB.batch(
      Array.from({ length: MAX_DRAFTS - 2 }, (_, i) =>
        row.bind(`full-${i}`, player),
      ),
    );
    const copy = () => post(`${path}/copy`, {}, cookie);
    expect((await copy()).status).toBe(200);
    const full = [
      await copy(),
      await post("/api/creations", { type, doc: DOC }, cookie),
    ];
    for (const res of full) {
      expect([res.status, await res.json()]).toEqual([409, { error: "limit" }]);
    }
  });
});

describe("the admin's drafts", () => {
  const ADMIN_PASSWORD = "test-only-password";
  const site = withEnv({
    DEV_LOGIN: "1",
    ADMIN_PASSWORD,
    ADMIN_LOGINS: { limit: async () => ({ success: true }) },
  });
  const adminLogin = async () => {
    const body = { password: ADMIN_PASSWORD };
    const res = await post("/api/admin/login", body, "", site);
    expect(res.status).toBe(200);
    return cookieOf(res, "bf_admin") ?? "";
  };
  const AS_ADMIN = "?as=admin";
  const listed = async (cookie: string, query = "") => {
    const list = await read(`/api/creations${query}`, cookie, site);
    const { entries } = list as { entries: { id: string }[] };
    return entries.map(({ id }) => `/api/creations/${id}`);
  };
  /** The status of every creations route, with a request it would take. */
  const statuses = async (path: string, cookie: string, query = "") => {
    const all = [
      await get(`/api/creations${query}`, cookie, site),
      await post(`/api/creations${query}`, { type, doc: DOC }, cookie, site),
      await get(path + query, cookie, site),
      await put(path + query, { rev: 1, title: "", doc: DOC }, cookie, site),
      await post(`${path}/copy${query}`, {}, cookie, site),
      await del(path + query, {}, cookie, site),
    ];
    return all.map((r) => r.status);
  };
  const REFUSED = Array(6).fill(401);

  it("need no session", async () => {
    const admin = await adminLogin();
    const path = await create(admin, site, AS_ADMIN);
    const save = { rev: 1, title: "Two", doc: DOC };
    const saved = await put(path + AS_ADMIN, save, admin, site);
    expect(await saved.json()).toEqual({ rev: 2 });
    expect(await read(path + AS_ADMIN, admin, site)).toMatchObject({
      title: "Two",
      doc: DOC,
      rev: 2,
    });
    const copied = await post(`${path}/copy${AS_ADMIN}`, {}, admin, site);
    expect(copied.status).toBe(200);
    const copy = `/api/creations/${((await copied.json()) as { id: string }).id}`;
    expect(await read(copy + AS_ADMIN, admin, site)).toMatchObject({
      title: "Two",
    });
    const named = { title: " Three " };
    const other = await post(`${path}/copy${AS_ADMIN}`, named, admin, site);
    const { id } = (await other.json()) as { id: string };
    const made = await read(`/api/creations/${id}${AS_ADMIN}`, admin, site);
    expect(made).toMatchObject({ title: "Three", doc: DOC, rev: 1 });
    const both = expect.arrayContaining([path, copy]);
    expect(await listed(admin, AS_ADMIN)).toEqual(both);
    expect((await del(path + AS_ADMIN, {}, admin, site)).status).toBe(200);
    expect(await listed(admin, AS_ADMIN)).not.toContain(path);
  });

  it("are all the admin gets without one", async () => {
    const admin = await adminLogin();
    const others = [
      await get(`/api/progress${AS_ADMIN}`, admin, site),
      await get(`/api/me${AS_ADMIN}`, admin, site),
      await post(`/api/attempts${AS_ADMIN}`, {}, admin, site),
      await post(`/api/hints${AS_ADMIN}`, {}, admin, site),
      await post(`/api/shop${AS_ADMIN}`, {}, admin, site),
    ];
    expect(others.map((r) => r.status)).toEqual(Array(5).fill(401));
  });

  it("are closed to a guest and a player who are not the admin", async () => {
    const path = await create(await adminLogin(), site, AS_ADMIN);
    const player = await signIn("Not the admin");
    expect(await statuses(path, "")).toEqual(REFUSED);
    expect(await statuses(path, "", AS_ADMIN)).toEqual(REFUSED);
    expect(await statuses(path, player, AS_ADMIN)).toEqual(REFUSED);
  });

  it("never stand in for a player whose session has ended", async () => {
    const admin = await adminLogin();
    const player = await signIn("Signed out");
    const path = await create(player, site);
    expect((await post("/api/auth/logout", {}, player)).status).toBe(200);
    expect(await statuses(path, `${player}; ${admin}`)).toEqual(REFUSED);
    expect(await statuses(path, admin)).toEqual(REFUSED);
  });

  it("are apart from a player's, also when that player is the admin", async () => {
    const admin = await adminLogin();
    const player = await signIn("Admin too");
    const both = `${player}; ${admin}`;
    const adminPath = await create(both, site, AS_ADMIN);
    const ownPath = await create(both, site);
    expect(await listed(player)).toEqual([ownPath]);
    expect(await listed(both)).toEqual([ownPath]);
    const seen = await listed(both, AS_ADMIN);
    expect(seen).toContain(adminPath);
    expect(seen).not.toContain(ownPath);
    expect((await get(ownPath + AS_ADMIN, both, site)).status).toBe(404);
    expect((await get(adminPath, both, site)).status).toBe(404);
  });
});

it("no official level has the id of a player's", () => {
  expect(allLevels.filter((l) => l.id.startsWith("made-"))).toEqual([]);
});
