import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { levelType, registry } from "../../src/core/registry.ts";
import {
  board,
  boards,
  draft,
  get,
  idOf,
  patch,
  post,
  publish,
  signIn,
  solutionOf,
} from "./helpers.ts";

// Lists are cached: each test asks through a cache that keeps nothing.
beforeEach(async () => {
  const none = { match: async () => undefined, put: async () => {} };
  vi.stubGlobal("caches", { default: none });
  await testEnv.DB.batch(
    ["creations", "creation_plays", "creation_reports"].map((table) =>
      testEnv.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const other = boards.find((l) => l.type !== board.type)?.type ?? "";
const idAt = (n: number) => `made-${String(n).padStart(12, "0")}`;

/** Stores a level as publishing would; for more than a day's limit of them. */
const insert = (playerId: string, n: number, over: object = {}) => {
  const row = {
    id: idAt(n),
    player_id: playerId,
    type: board.type,
    title: `Level ${n}`,
    doc: '{"level":"DRAFT"}',
    data: JSON.stringify(board.data),
    solution: '"SOLUTION"',
    difficulty: "medium",
    status: "published",
    created_at: 0,
    updated_at: 0,
    published_at: n,
    ...over,
  };
  const names = Object.keys(row);
  return testEnv.DB.prepare(
    `INSERT INTO creations (${names}) VALUES (${names.map(() => "?")})`,
  ).bind(...Object.values(row));
};
/** `solvedAt` null: started only. */
const addPlay = (
  n: number,
  playerId: string,
  solvedAt: number | null = null,
  ms: number | null = null,
) =>
  testEnv.DB.prepare(
    `INSERT INTO creation_plays
     (creation_id, player_id, started_at, solved_at, duration_ms, submission)
     VALUES (?, ?, 1, ?, ?, ?)`,
  ).bind(idAt(n), playerId, solvedAt, ms, solvedAt && '{"mine":1}');

type List = { entries: Record<string, unknown>[]; total: number };
const list = async (query = "") => {
  const res = await get(`/api/community${query}`);
  expect(res.status).toBe(200);
  return (await res.json()) as List;
};
const ids = async (query = "") => (await list(query)).entries.map((e) => e.id);

it("lists published levels only, by type and difficulty", async () => {
  const author = await signIn("Author");
  // Not on the leaderboards, but named on what they publish.
  await patch("/api/me", { nickname: "Renamed", hidden: true }, author);
  const by = await idOf(author);
  await testEnv.DB.batch([
    insert(by, 1),
    insert(by, 2, { difficulty: "easy" }),
    insert(by, 3, { type: other }),
    ...["draft", "withdrawn", "removed"].map((status, i) =>
      insert(by, 4 + i, { status }),
    ),
    addPlay(1, "p1", 9, 8),
    addPlay(1, "p2"),
  ]);
  expect(await ids()).toEqual([idAt(3), idAt(2), idAt(1)]);
  expect(await ids(`?type=${board.type}`)).toEqual([idAt(2), idAt(1)]);
  expect(await ids("?difficulty=medium")).toEqual([idAt(3), idAt(1)]);
  expect(await list(`?type=${board.type}&difficulty=medium`)).toEqual({
    entries: [
      {
        id: idAt(1),
        type: board.type,
        title: "Level 1",
        difficulty: "medium",
        author: "Renamed",
        publishedAt: 1,
        plays: 2,
        solves: 1,
      },
    ],
    total: 1,
  });
  expect(await list("?difficulty=hard")).toEqual({ entries: [], total: 0 });
  await insert(by, 7, { difficulty: "hard" }).run();
  for (const [query, found] of [
    ["easy,medium", [3, 2, 1]],
    ["hard,easy", [7, 2]],
    ["easy%2Chard,easy", [7, 2]],
    ["hard,medium,easy", [7, 3, 2, 1]],
  ] as const) {
    const { entries, total } = await list(`?difficulty=${query}`);
    expect(entries.map((e) => e.id)).toEqual(found.map(idAt));
    expect(total).toBe(found.length);
  }

  const notCreatable = Object.keys(registry).find(
    (type) => !levelType(type)?.creatable,
  );
  expect(notCreatable).toBeDefined();
  for (const query of [
    `type=${notCreatable}`,
    "type=constructor",
    "type=",
    "difficulty=extreme",
    "difficulty=constructor",
    "difficulty=",
    "difficulty=easy,extreme",
    "difficulty=easy,",
  ]) {
    expect((await get(`/api/community?${query}`)).status).toBe(404);
  }
  for (const n of [4, 5, 6]) {
    expect((await get(`/api/community/${idAt(n)}`, author)).status).toBe(404);
  }
});

it("lists one author's published levels, and says nothing of others", async () => {
  const [ann, bob, cat] = await Promise.all(
    ["Ann", "Bob", "Cat"].map(async (name) => idOf(await signIn(name))),
  );
  await testEnv.DB.batch([
    insert(ann ?? "", 1),
    insert(ann ?? "", 2, { type: other }),
    insert(ann ?? "", 3, { status: "withdrawn" }),
    insert(bob ?? "", 4),
    insert(cat ?? "", 5, { status: "draft" }),
  ]);
  expect(await ids(`?player=${ann}`)).toEqual([idAt(2), idAt(1)]);
  expect(await ids(`?player=${ann}&type=${other}`)).toEqual([idAt(2)]);
  const none = { entries: [], total: 0 };
  expect(await list(`?player=${cat}`)).toEqual(none);
  expect(await list(`?player=${crypto.randomUUID()}`)).toEqual(none);
  for (const id of ["", "admin", `${ann}'`]) {
    expect(await list(`?player=${id}`)).toEqual(none);
  }
});

it("sorts by date or plays, 24 a page", async () => {
  const by = await idOf(await signIn("Author"));
  await testEnv.DB.batch([
    ...Array.from({ length: 48 }, (_, i) => insert(by, i + 1)),
    insert(by, 49, { published_at: 48 }), // as new as 48: the id decides
    ...["p1", "p2"].map((p) => addPlay(5, p)),
    ...[7, 3].map((n) => addPlay(n, "p1")),
  ]);
  const newest = [48, 49, ...Array.from({ length: 47 }, (_, i) => 47 - i)];
  const played = [5, 7, 3, ...newest.filter((n) => ![5, 7, 3].includes(n))];
  for (const [query, order, page] of [
    ["", newest, 1],
    ["?sort=nope&page=x", newest, 1],
    ["?page=2", newest, 2],
    ["?page=3", newest, 3],
    ["?page=9999", newest, 3],
    ["?sort=played", played, 1],
    ["?sort=played&page=2", played, 2],
  ] as const) {
    const { entries, total } = await list(query);
    expect(total).toBe(49);
    expect(entries.map((e) => e.id)).toEqual(
      order.slice((page - 1) * 24, page * 24).map(idAt),
    );
  }
});

it("caches a list by what was checked, never by the query as it came", async () => {
  const kept = new Map<string, Response>();
  vi.stubGlobal("caches", {
    default: {
      match: async (key: Request) => kept.get(key.url)?.clone(),
      put: async (key: Request, res: Response) => void kept.set(key.url, res),
    },
  });
  for (const query of [
    "",
    "?again=1",
    "?page=x&sort=junk",
    "?sort=new&page=1",
    "?page=-1&page=2",
    "?difficulty=hard,easy,medium",
  ]) {
    const res = await get(`/api/community${query}`);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=30");
  }
  expect(kept.size).toBe(1);
  await get("/api/community?type=nope");
  expect(kept.size).toBe(1);
  for (const query of [
    `type=${board.type}`,
    "difficulty=easy",
    "sort=played",
    `player=${crypto.randomUUID()}`,
  ]) {
    await get(`/api/community?${query}`);
  }
  expect(kept.size).toBe(5);
  for (const both of ["easy,medium", "medium,easy", "easy,medium,easy"]) {
    await get(`/api/community?difficulty=${both}`);
  }
  expect(kept.size).toBe(6);
});

it("gives everybody a level, and each player only their own solve", async () => {
  const author = await signIn("Author");
  const ann = await signIn("Ann");
  const bob = await signIn("Bob");
  await testEnv.DB.batch([
    insert(await idOf(author), 1),
    addPlay(1, await idOf(ann), 9, null),
    addPlay(1, await idOf(bob)),
  ]);
  const path = `/api/community/${idAt(1)}`;
  const { nickname } = (await (await get("/api/me", author)).json()) as {
    nickname: string;
  };
  const same = {
    // Without `no` and `added`.
    level: {
      id: idAt(1),
      type: board.type,
      difficulty: "medium",
      credit: { name: nickname },
      data: board.data,
    },
    title: "Level 1",
    author: nickname,
    authorId: await idOf(author),
    plays: 2,
    solves: 1,
  };
  const past = { at: 9, ms: null, submission: { mine: 1 } };
  for (const [cookie, own] of [
    ["", { mine: false, past: null }],
    [author, { mine: true, past: null }],
    [ann, { mine: false, past }],
    [bob, { mine: false, past: null }], // started, not solved
  ] as const) {
    const res = await get(path, cookie);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ ...same, ...own });
  }
  for (const id of [idAt(2), "made-x", board.id, "constructor"]) {
    expect((await get(`/api/community/${id}`)).status).toBe(404);
  }
  // Only these two paths: those below them are not theirs to refuse.
  expect((await post("/api/community")).status).toBe(405);
  expect((await post(path)).status).toBe(405);
  expect((await post(`${path}/start`)).status).not.toBe(405);
});

it("never shows the author's solution or draft", async () => {
  const author = await signIn("Author");
  const path = await draft(author);
  expect((await publish(path, author)).status).toBe(200);
  await testEnv.DB.prepare("UPDATE creations SET doc = ?")
    .bind('{"level":"DRAFT"}')
    .run();
  const solution = JSON.stringify(solutionOf(board));
  const id = path.split("/")[3];
  for (const at of ["/api/community", `/api/community/${id}`]) {
    for (const cookie of ["", author]) {
      const text = await (await get(at, cookie)).text();
      expect(text).toContain(id);
      for (const secret of [solution, '"solution"', '"doc"', "DRAFT"]) {
        expect(text).not.toContain(secret);
      }
    }
  }
});

const NOW = Date.UTC(2027, 0, 6, 12);
const at = (ms: number) => vi.setSystemTime(NOW + ms);
const path = `/api/community/${idAt(1)}`;
const right = { submission: solutionOf(board) };
const answerOf = async (sent: Promise<Response>) => {
  const res = await sent;
  return [res.status, await res.json()];
};
const OK = [200, { ok: true }];
const solved = (ms: number | null) => [200, { ok: true, ms }];
const error = (status: number, name: string) => [status, { error: name }];
const rows = async (table: string) =>
  (await testEnv.DB.prepare(`SELECT * FROM ${table}`).all()).results;

/** Level 1 of a new author, at a time that stands still; the author's cookie. */
async function published() {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  const author = await signIn("Author");
  await insert(await idOf(author), 1).run();
  return author;
}

it("lets a guest read, but not start, solve or report", async () => {
  await published();
  for (const [action, body] of [
    ["start", {}],
    ["solve", right],
    ["report", { reason: "broken" }],
  ] as const) {
    const sent = post(`${path}/${action}`, body);
    expect(await answerOf(sent)).toEqual(error(401, "no-session"));
  }
  expect((await get(path)).status).toBe(200);
  expect(await rows("creation_plays")).toEqual([]);
  expect(await rows("creation_reports")).toEqual([]);
});

it("keeps the first solve, by the server's clock", async () => {
  await published();
  const ann = await signIn("Ann");
  const start = () => answerOf(post(`${path}/start`, {}, ann));
  const solve = (body: object = right) =>
    answerOf(post(`${path}/solve`, body, ann));
  expect(await start()).toEqual(OK);
  at(1000);
  expect(await start()).toEqual(OK);
  at(3000);
  for (const submission of [null, {}, "x"]) {
    const wrong = [200, { ok: false, reason: "wrong" }];
    expect(await solve({ submission })).toEqual(wrong);
  }
  const deep = JSON.parse("[".repeat(5000) + "]".repeat(5000));
  expect(await solve({ submission: deep })).toEqual(error(400, "bad-request"));
  const row = { creation_id: idAt(1), player_id: await idOf(ann) };
  expect(await rows("creation_plays")).toEqual([
    {
      ...row,
      started_at: NOW + 1000,
      solved_at: null,
      duration_ms: null,
      submission: null,
    },
  ]);
  at(5000);
  expect(await solve()).toEqual(solved(4000));
  const kept = [
    {
      ...row,
      started_at: NOW + 1000,
      solved_at: NOW + 5000,
      duration_ms: 4000,
      submission: JSON.stringify(right.submission),
    },
  ];
  expect(await rows("creation_plays")).toEqual(kept);
  // Played again, or sent again after a lost answer.
  at(9000);
  expect(await start()).toEqual(OK);
  at(9500);
  expect(await solve()).toEqual(solved(4000));
  expect(await rows("creation_plays")).toEqual(kept);
  expect(await (await get(path, ann)).json()).toMatchObject({
    plays: 1,
    solves: 1,
    past: { at: NOW + 5000, ms: 4000, submission: right.submission },
  });
});

it("keeps a solve without a start, with no time", async () => {
  await published();
  const bob = await signIn("Bob");
  const solve = () => answerOf(post(`${path}/solve`, right, bob));
  expect(await solve()).toEqual(solved(null));
  // A start that comes too late gives it none either.
  expect(await answerOf(post(`${path}/start`, {}, bob))).toEqual(OK);
  at(1000);
  expect(await solve()).toEqual(solved(null));
  expect(await rows("creation_plays")).toMatchObject([
    { started_at: null, solved_at: NOW, duration_ms: null },
  ]);
});

it("checks the author's own solve, but does not count it", async () => {
  const author = await published();
  expect(await answerOf(post(`${path}/start`, {}, author))).toEqual(OK);
  const solve = (body: object) => answerOf(post(`${path}/solve`, body, author));
  const wrong = [200, { ok: false, reason: "wrong" }];
  expect(await solve({ submission: null })).toEqual(wrong);
  expect(await solve(right)).toEqual(solved(null));
  expect(await rows("creation_plays")).toEqual([]);
  const body = await (await get(path, author)).json();
  expect(body).toMatchObject({ plays: 0, solves: 0, past: null });
});

it("stays out of the game: no stars, no solve, no official ids", async () => {
  await published();
  const ann = await signIn("Ann");
  const tables = [
    "ledger",
    "solves",
    "day_solves",
    "attempts",
    "daily_times",
    "favorites",
    "fails",
  ];
  await testEnv.DB.batch(
    tables.map((table) => testEnv.DB.prepare(`DELETE FROM ${table}`)),
  );
  await post(`${path}/start`, {}, ann);
  await post(`${path}/solve`, { submission: null }, ann);
  expect(await answerOf(post(`${path}/solve`, right, ann))).toEqual(solved(0));
  const res = await post("/api/attempts", { levelId: idAt(1) }, ann);
  expect(res.status).toBe(404);
  for (const table of tables) {
    expect([table, await rows(table)]).toEqual([table, []]);
  }
  const official = `/api/community/${board.id}`;
  for (const sent of [
    post(`${official}/start`, {}, ann),
    post(`${official}/solve`, right, ann),
    post(`${official}/report`, { reason: "broken" }, ann),
  ]) {
    expect(await answerOf(sent)).toEqual(error(404, "not-found"));
  }
});

it("takes nothing for a level that is not published", async () => {
  await published();
  const ann = await signIn("Ann");
  for (const status of ["draft", "withdrawn", "removed"]) {
    await testEnv.DB.prepare("UPDATE creations SET status = ?")
      .bind(status)
      .run();
    for (const sent of [
      post(`${path}/start`, {}, ann),
      post(`${path}/solve`, right, ann),
      post(`${path}/report`, { reason: "broken" }, ann),
    ]) {
      expect(await answerOf(sent)).toEqual(error(404, "not-found"));
    }
  }
  expect(await rows("creation_plays")).toEqual([]);
  expect(await rows("creation_reports")).toEqual([]);
});

it("keeps one report per player, until it is resolved", async () => {
  const author = await published();
  const ann = await signIn("Ann");
  const bob = await signIn("Bob");
  const report = (reason: unknown, cookie = ann) =>
    answerOf(post(`${path}/report`, { reason }, cookie));
  for (const reason of ["rude", "", null, undefined]) {
    expect(await report(reason)).toEqual(error(400, "bad-request"));
  }
  expect(await report("broken", author)).toEqual(error(409, "own-level"));
  expect(await rows("creation_reports")).toEqual([]);

  expect(await report("broken")).toEqual(OK);
  at(1000);
  expect(await report("copied")).toEqual(OK);
  const first = {
    creation_id: idAt(1),
    player_id: await idOf(ann),
    reason: "broken",
    at: NOW,
    resolved_at: null,
  };
  expect(await rows("creation_reports")).toEqual([first]);

  await testEnv.DB.prepare("UPDATE creation_reports SET resolved_at = 1").run();
  expect(await report("copied")).toEqual(OK);
  expect(await rows("creation_reports")).toEqual([
    { ...first, reason: "copied", at: NOW + 1000 },
  ]);
  expect(await report("other", bob)).toEqual(OK);
  expect(await rows("creation_reports")).toHaveLength(2);
});
