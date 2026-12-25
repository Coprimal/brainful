import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DELETED_OWNER } from "../../src/core/creation.ts";
import {
  board,
  bodyOf,
  call,
  del,
  draft,
  get,
  idOf,
  ORIGIN,
  post,
  publish,
  signIn,
  withEnv,
} from "./helpers.ts";

const { DB } = testEnv;
const said = async (res: Response) => [res.status, await res.json()];
const OK = [200, { ok: true }];
const erase = (cookie: string) => del("/api/me", {}, cookie);

type Row = Record<string, unknown>;
type Column = { name: string; type: string; notnull: 0 | 1; pk: number };

/** Every table of the schema with its columns. */
async function schema(): Promise<[table: string, columns: Column[]][]> {
  const { results } = await DB.prepare(
    `SELECT name FROM sqlite_master WHERE type = 'table'
       AND name NOT LIKE 'sqlite%' AND substr(name, 1, 4) <> '_cf_'`,
  ).all<{ name: string }>();
  return Promise.all(
    results.map(async ({ name }): Promise<[string, Column[]]> => {
      const columns = await DB.prepare("SELECT * FROM pragma_table_info(?)")
        .bind(name)
        .all<Column>();
      return [name, columns.results];
    }),
  );
}

/** Every row there is that names one of these. */
async function rowsWith(...texts: string[]): Promise<Row[]> {
  const all = await DB.batch<Row>(
    (await schema()).map(([table]) => DB.prepare(`SELECT * FROM ${table}`)),
  );
  return all
    .flatMap(({ results }) => results)
    .filter((row) => texts.some((text) => JSON.stringify(row).includes(text)));
}

/** The addresses whose kept copy was dropped. */
let dropped: string[];
beforeEach(() => {
  dropped = [];
  // Lists of levels are cached: ask through a cache that keeps nothing.
  const none = {
    match: async () => undefined,
    put: async () => {},
    delete: async ({ url }: Request) => dropped.push(url) > 0,
  };
  vi.stubGlobal("caches", { default: none });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("leaves the player's id in no table, and other players' rows alone", async () => {
  const cookie = await signIn("Gone");
  await signIn("Gone"); // on another device
  const gone = await idOf(cookie);
  const other = await idOf(await signIn("Other"));
  // Whatever tables there are by now, a row of each player in all of them.
  const owned = (await schema()).filter(([, columns]) =>
    columns.some((c) => c.name === "player_id"),
  );
  let n = 0;
  const value = ({ type }: Column) => {
    n++;
    if (type === "INTEGER") return n;
    return type === "BLOB" ? new Uint8Array([n]) : `text-${n}`;
  };
  for (const [table, all] of owned) {
    const columns = all.filter(
      (c) => c.notnull || c.pk || c.name === "player_id",
    );
    for (const id of [gone, other]) {
      await DB.prepare(
        `INSERT INTO ${table} (${columns.map((c) => c.name)})
         VALUES (${columns.map(() => "?")})`,
      )
        .bind(...columns.map((c) => (c.name === "player_id" ? id : value(c))))
        .run();
    }
  }
  expect(owned.length).toBeGreaterThan(14);
  expect((await rowsWith(gone)).length).toBeGreaterThan(owned.length);
  const others = await rowsWith(other);

  expect(await said(await erase(cookie))).toEqual(OK);
  expect(await rowsWith(gone)).toEqual([]);
  expect(await rowsWith(other)).toEqual(others);
});

it("takes the puzzles of the player's IQ tests along, and only those", async () => {
  const cookie = await signIn("Tested");
  const other = await signIn("Tested too");
  const ids = [];
  for (const who of [cookie, other]) {
    const { test } = (await (await post("/api/iq", {}, who)).json()) as {
      test: { id: string };
    };
    ids.push(test.id);
  }
  const [mine = "", theirs = ""] = ids;
  expect(await rowsWith(mine)).toHaveLength(2); // the test and its puzzle
  expect(await said(await erase(cookie))).toEqual(OK);
  expect(await rowsWith(mine)).toEqual([]);
  expect(await rowsWith(theirs)).toHaveLength(2);
});

it("ends every session, and the same identity comes back as a new player", async () => {
  const cookie = await signIn("Back");
  const elsewhere = await signIn("Back");
  const id = await idOf(cookie);
  await DB.prepare("INSERT INTO pictures VALUES (?, 'face', x'00', 0)")
    .bind(id)
    .run();
  const res = await erase(cookie);
  expect(res.status).toBe(200);
  expect(res.headers.getSetCookie()).toEqual([
    expect.stringMatching(/^bf_session=; .*Max-Age=0;/),
  ]);
  expect(dropped).toEqual([`${ORIGIN}/api/pictures/face`]);
  for (const old of [cookie, elsewhere]) {
    expect((await get("/api/me", old)).status).toBe(401);
    expect((await erase(old)).status).toBe(401);
  }
  const again = await idOf(await signIn("Back"));
  expect(again).toBeTruthy();
  expect(again).not.toBe(id);
});

it("refuses a session that is not recent, and nothing is gone", async () => {
  const cookie = await signIn("Late");
  const id = await idOf(cookie);
  await draft(cookie);
  await DB.prepare("UPDATE sessions SET signed_in_at = ? WHERE player_id = ?")
    .bind(Date.now() - 10 * 60 * 1000 - 1, id)
    .run();
  const before = await rowsWith(id);
  expect(await said(await erase(cookie))).toEqual([
    403,
    { error: "sign-in-again" },
  ]);
  expect(await rowsWith(id)).toEqual(before);
});

it("keeps published levels playable without their author, and the admin's hold on them", async () => {
  const author = await signIn("Author");
  const id = await idOf(author);
  const player = await signIn("Player");
  const paths = [];
  for (const _ of [1, 2, 3, 4]) paths.push(await draft(author));
  const [kept = "", withdrawn = "", removed = "", left = ""] = paths.map(
    (path) => path.split("/")[3],
  );
  const status = (made: string, now: string) =>
    DB.prepare("UPDATE creations SET status = ? WHERE id = ?")
      .bind(now, made)
      .run();
  await publish(`/api/creations/${kept}`, author);
  for (const made of [kept, withdrawn, removed]) {
    await status(made, "published");
    const path = `/api/community/${made}`;
    await post(`${path}/start`, {}, player);
    await post(`${path}/report`, { reason: "broken" }, player);
  }
  await status(withdrawn, "withdrawn");
  await status(removed, "removed");

  expect(await said(await erase(author))).toEqual(OK);
  // The draft and the withdrawn level went, with others' plays and reports.
  expect(await rowsWith(id, left, withdrawn)).toEqual([]);
  const owners = await DB.prepare(
    "SELECT id, player_id FROM creations WHERE id IN (?, ?) ORDER BY rowid",
  )
    .bind(kept, removed)
    .all();
  expect(owners.results).toEqual([
    { id: kept, player_id: DELETED_OWNER },
    { id: removed, player_id: DELETED_OWNER },
  ]);

  const path = `/api/community/${kept}`;
  const list = await (await get("/api/community")).json();
  expect(list).toMatchObject({ total: 1, entries: [{ id: kept, author: "" }] });
  expect(await (await get(path, player)).json()).toMatchObject({
    level: { id: kept, credit: { name: "?" } },
    author: "",
    authorId: "",
    plays: 1,
    mine: false,
  });
  const { submission } = bodyOf(board);
  const solve = await post(`${path}/solve`, { submission }, player);
  expect(await solve.json()).toMatchObject({ ok: true });

  // The link preview names nobody.
  const page = '<meta property="og:description" content="">';
  const ASSETS = { fetch: async () => new Response(page) };
  const preview = await call(`/play/${kept}`, {}, withEnv({ ASSETS }));
  const text = await preview.text();
  expect(text).toContain("Medium. Can you");

  const admin = withEnv({ DEV_ADMIN: "1" });
  const reports = await get("/api/admin/reports", "", admin);
  expect(await reports.json()).toMatchObject({
    open: [{ id: kept, author: "" }],
    removed: [{ id: removed, author: "" }],
  });
  const body = { action: "remove", reason: "broken" };
  const act = await post(`/api/admin/creations/${kept}`, body, "", admin);
  expect(await said(act)).toEqual(OK);
  expect((await get(path)).status).toBe(404);
});
