import { env as testEnv } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { MAX_DOC_BYTES, MAX_DRAFTS } from "../../src/core/creation.ts";
import { registry } from "../../src/core/registry.ts";
import { allLevels } from "../../src/worker/levels.ts";
import { del, get, idOf, post, put, signIn } from "./helpers.ts";

const type = Object.entries(registry).find(([, t]) => "creatable" in t)?.[0];
const notCreatable = Object.entries(registry).find(
  ([, t]) => !("creatable" in t),
)?.[0];
const DOC = { level: { w: 5 }, solved: "RRD" };

const create = async (cookie: string, doc: unknown = DOC) => {
  const res = await post("/api/creations", { type, title: "One", doc }, cookie);
  expect(res.status).toBe(200);
  return `/api/creations/${((await res.json()) as { id: string }).id}`;
};
const read = async (path: string, cookie: string) =>
  (await get(path, cookie)).json();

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

it("no official level has the id of a player's", () => {
  expect(allLevels.filter((l) => l.id.startsWith("made-"))).toEqual([]);
});
