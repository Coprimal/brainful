import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  board,
  cookieOf,
  del,
  draft,
  get,
  idOf,
  patch,
  post,
  publish,
  signIn,
  withEnv,
} from "./helpers.ts";

const ADMIN_PASSWORD = "test-only-password";
const site = withEnv({
  DEV_LOGIN: "1",
  ADMIN_PASSWORD,
  ADMIN_LOGINS: { limit: async () => ({ success: true }) },
});
let admin = "";

beforeEach(async () => {
  // Lists of levels are cached: ask through a cache that keeps nothing.
  const none = { match: async () => undefined, put: async () => {} };
  vi.stubGlobal("caches", { default: none });
  await testEnv.DB.batch(
    ["creations", "creation_plays", "creation_reports"].map((table) =>
      testEnv.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
  const login = { password: ADMIN_PASSWORD };
  const res = await post("/api/admin/login", login, "", site);
  admin = cookieOf(res, "bf_admin") ?? "";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const REPORTS = "/api/admin/reports";
const answerOf = async (sent: Promise<Response>) => {
  const res = await sent;
  return [res.status, await res.json()];
};
const OK = [200, { ok: true }];
const error = (status: number, name: string) => [status, { error: name }];

const act = (id: string, body: unknown, cookie = admin) =>
  answerOf(post(`/api/admin/creations/${id}`, body, cookie, site));
const remove = (id: string, reason = "broken") =>
  act(id, { action: "remove", reason });

type Row = Record<string, unknown> & { id: string };
const reports = async () => {
  const res = await get(REPORTS, admin, site);
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  return (await res.json()) as { open: Row[]; removed: Row[] };
};

const idAt = (n: number) => `made-${String(n).padStart(12, "0")}`;
/** Stores a level of `playerId`; for states that no route leads to. */
const insert = (playerId: string, n: number, status = "published") =>
  testEnv.DB.prepare(
    `INSERT INTO creations (id, player_id, type, title, doc, data, solution,
       difficulty, status, created_at, updated_at, published_at)
     VALUES (?, ?, ?, '<b>x</b>', '"DOC"', '1', '"SOLUTION"', 'medium', ?, 0,
       0, ?)`,
  ).bind(idAt(n), playerId, board.type, status, n);
const report = (
  id: string,
  by: string,
  reason: string,
  at = 1,
  resolvedAt: number | null = null,
) =>
  testEnv.DB.prepare(
    "INSERT INTO creation_reports VALUES (?, ?, ?, ?, ?)",
  ).bind(id, by, reason, at, resolvedAt);

/** Everything the admin's actions could change. */
const stored = async () =>
  (
    await testEnv.DB.batch<Record<string, unknown>>([
      testEnv.DB.prepare("SELECT * FROM creations ORDER BY id"),
      testEnv.DB.prepare("SELECT * FROM creation_reports ORDER BY 1, 2"),
    ])
  ).map((r) => r.results);

/** A level published by the player, and its id. */
const published = async (cookie: string) => {
  const path = await draft(cookie);
  expect(await answerOf(publish(path, cookie))).toEqual(OK);
  return path.split("/")[3] ?? "";
};

it("lets in nobody but the admin", async () => {
  const player = await signIn("Player");
  await testEnv.DB.batch([
    insert(await idOf(player), 1),
    insert(await idOf(player), 2, "removed"),
    report(idAt(1), "p1", "broken"),
  ]);
  const before = await stored();
  const forbidden = error(403, "forbidden");
  for (const cookie of ["", player, "bf_admin=1.a"]) {
    expect(await answerOf(get(REPORTS, cookie, site))).toEqual(forbidden);
    for (const [id, body] of [
      [idAt(1), { action: "remove", reason: "broken" }],
      [idAt(1), { action: "dismiss" }],
      [idAt(2), { action: "restore" }],
      // Nor is it said that these are wrong.
      [idAt(3), { action: "dismiss" }],
      ["made-x", null],
    ] as const) {
      expect(await act(id, body, cookie)).toEqual(forbidden);
    }
  }
  expect(await stored()).toEqual(before);
});

it("takes one method on each path and leaves the login alone", async () => {
  const path = `/api/admin/creations/${idAt(1)}`;
  expect((await post(REPORTS, {}, admin, site)).status).toBe(405);
  expect((await get(path, admin, site)).status).toBe(405);
  expect((await del(path, {}, admin, site)).status).toBe(405);
  const status = await answerOf(get("/api/admin", admin, site));
  expect(status).toEqual([200, { on: true, admin: true }]);
});

it("lists reported levels by reports, and removed ones by date", async () => {
  const author = await signIn("Author");
  await patch("/api/me", { nickname: "Renamed" }, author);
  const by = await idOf(author);
  await testEnv.DB.batch([
    ...[1, 2, 3, 4, 5].map((n) => insert(by, n)),
    insert(by, 6, "withdrawn"),
    insert(by, 7, "removed"),
    insert(by, 8, "removed"),
    testEnv.DB.prepare(
      "UPDATE creations SET removed_reason = 'copied' WHERE id = ?",
    ).bind(idAt(8)),
    // 1: one open report, the other three are resolved.
    report(idAt(1), "p1", "other", 5),
    ...["p2", "p3", "p4"].map((p) => report(idAt(1), p, "broken", 1, 2)),
    // 2 and 3: as many as 1, but 3 was reported first, then 1 and 2 by id.
    report(idAt(2), "p1", "copied", 5),
    report(idAt(3), "p1", "copied", 4),
    // 4: the most. 5: only a resolved one.
    report(idAt(4), "p1", "broken", 9),
    report(idAt(4), "p2", "copied", 8),
    report(idAt(4), "p3", "broken", 7),
    report(idAt(5), "p1", "broken", 1, 2),
    report(idAt(6), "p1", "broken"),
    report(idAt(7), "p1", "broken"),
    testEnv.DB.prepare(
      `INSERT INTO creation_plays (creation_id, player_id, solved_at)
       VALUES (?1, 'p1', 9), (?1, 'p2', NULL)`,
    ).bind(idAt(4)),
  ]);
  const { open, removed } = await reports();
  const same = { type: board.type, title: "<b>x</b>", author: "Renamed" };
  expect(open.map((l) => l.id)).toEqual([4, 3, 1, 2].map(idAt));
  // All of it: neither the document nor the solution.
  expect(open[0]).toEqual({
    id: idAt(4),
    ...same,
    difficulty: "medium",
    publishedAt: 4,
    plays: 2,
    solves: 1,
    reasons: { broken: 2, copied: 1 },
    reports: 3,
  });
  expect(open[2]).toMatchObject({ reasons: { other: 1 }, reports: 1 });
  expect(removed).toEqual([
    { id: idAt(8), ...same, reason: "copied" },
    { id: idAt(7), ...same, reason: null },
  ]);
});

it("removes a level and restores it", async () => {
  const author = await signIn("Author");
  const id = await published(author);
  await report(id, "p1", "broken").run();
  const seen = async () => {
    const list = await (await get("/api/community")).json();
    const own = await (await get("/api/creations", author)).json();
    const { entries } = own as { entries: Row[] };
    return {
      page: (await get(`/api/community/${id}`)).status,
      listed: (list as { entries: Row[] }).entries.map((e) => e.id),
      reason: entries.find((e) => e.id === id)?.removedReason,
    };
  };
  const shown = { page: 200, listed: [id], reason: null };
  expect(await seen()).toEqual(shown);

  expect(await remove(id, "offensive-title")).toEqual(OK);
  const gone = { page: 404, listed: [], reason: "offensive-title" };
  expect(await seen()).toEqual(gone);
  expect(await reports()).toMatchObject({
    open: [],
    removed: [{ id, reason: "offensive-title" }],
  });

  expect(await act(id, { action: "restore" })).toEqual(OK);
  expect(await seen()).toEqual(shown);
  // Its reports were closed, so they do not come back.
  expect(await reports()).toEqual({ open: [], removed: [] });
});

it("dismisses the reports of one level, which stays", async () => {
  const by = await idOf(await signIn("Author"));
  await testEnv.DB.batch([
    insert(by, 1),
    insert(by, 2),
    report(idAt(1), "p1", "broken"),
    report(idAt(1), "p2", "other", 1, 2),
    report(idAt(2), "p1", "broken"),
  ]);
  const [levels] = await stored();
  expect(await act(idAt(1), { action: "dismiss" })).toEqual(OK);
  expect((await reports()).open.map((l) => l.id)).toEqual([idAt(2)]);
  const [after, rows] = await stored();
  expect(after).toEqual(levels);
  expect(rows?.[0]?.resolved_at).toBeGreaterThan(2);
  expect(rows?.[1]?.resolved_at).toBe(2);
  // None left to close.
  expect(await act(idAt(1), { action: "dismiss" })).toEqual(OK);
});

it("changes nothing on a level in another status or a bad request", async () => {
  const by = await idOf(await signIn("Author"));
  const statuses = ["published", "draft", "withdrawn", "removed"];
  await testEnv.DB.batch(
    statuses.flatMap((status, n) => [
      insert(by, n, status),
      report(idAt(n), "p1", "broken"),
    ]),
  );
  const before = await stored();
  for (const n of [1, 2, 3]) {
    const refused = error(409, "not-published");
    expect(await remove(idAt(n))).toEqual(refused);
    expect(await act(idAt(n), { action: "dismiss" })).toEqual(refused);
  }
  for (const n of [0, 1, 2]) {
    const sent = act(idAt(n), { action: "restore" });
    expect(await sent).toEqual(error(409, "not-removed"));
  }
  for (const id of [idAt(9), "made-x", board.id]) {
    expect(await remove(id)).toEqual(error(404, "not-found"));
  }
  for (const body of [
    null,
    {},
    { action: "remove" },
    { action: "remove", reason: "constructor" },
    { action: "delete" },
  ]) {
    expect(await act(idAt(0), body)).toEqual(error(400, "bad-request"));
  }
  expect(await stored()).toEqual(before);
});

it("stops the board from being published again, by the reason", async () => {
  const author = await signIn("Author");
  const other = await signIn("Someone else");
  const again = async (cookie: string) =>
    answerOf(publish(await draft(cookie), cookie));
  const stopped = [200, { ok: false, reason: "removed-before" }];
  const id = await published(author);

  expect(await remove(id, "broken")).toEqual(OK);
  expect(await again(author)).toEqual(stopped);
  expect(await again(other)).toEqual(stopped);

  expect(await act(id, { action: "restore" })).toEqual(OK);
  expect(await remove(id, "copied")).toEqual(OK);
  expect(await again(author)).toEqual(stopped);
  expect(await again(other)).toEqual(OK);
});
