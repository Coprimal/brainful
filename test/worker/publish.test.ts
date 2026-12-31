import { env as testEnv } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { canonical } from "../../src/core/canonical.ts";
import { MAX_PUBLISHED_A_DAY } from "../../src/core/creation.ts";
import type { Level } from "../../src/core/level.ts";
import { levelType, registry } from "../../src/core/registry.ts";
import { sha256 } from "../../src/worker/api.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  board,
  boards,
  bodyOf,
  cookieOf,
  del,
  draft,
  get,
  idOf,
  post,
  publish,
  put,
  signIn,
  solutionOf,
  withEnv,
} from "./helpers.ts";

const [, second] = boards as [Level, Level];
const notCreatable = Object.entries(registry).find(
  ([, t]) => !("creatable" in t),
)?.[0];

const answerOf = async (sent: Promise<Response>) => {
  const res = await sent;
  return [res.status, await res.json()];
};
const OK = [200, { ok: true }];
const no = (reason: string) => [200, { ok: false, reason }];
const error = (status: number, name: string) => [status, { error: name }];

const stored = (path: string) =>
  testEnv.DB.prepare("SELECT * FROM creations WHERE id = ?")
    .bind(path.split("/")[3])
    .first<Record<string, unknown>>();
const set = (path: string, column: string, value: unknown) =>
  testEnv.DB.prepare(`UPDATE creations SET ${column} = ? WHERE id = ?`)
    .bind(value, path.split("/")[3])
    .run();

// The same few boards are in every test.
beforeEach(async () => {
  await testEnv.DB.prepare(
    "DELETE FROM creations WHERE data_hash IS NOT NULL",
  ).run();
});

describe("publishing", () => {
  it("stores the level as the server checked it", async () => {
    const cookie = await signIn("Author");
    const path = await draft(cookie);
    const before = Date.now();
    expect(await answerOf(publish(path, cookie))).toEqual(OK);
    const row = await stored(path);
    const data = levelType(board.type)?.schema.parse(board.data);
    expect(row).toMatchObject({
      status: "published",
      data: JSON.stringify(data),
      solution: JSON.stringify(solutionOf(board)),
      difficulty: "medium",
      data_hash: await sha256(canonical(data)),
      rev: 1,
    });
    expect(row?.published_at).toBeGreaterThanOrEqual(before);
    expect(row?.published_at).toBeLessThanOrEqual(Date.now());
  });

  it("is refused with a wrong solution, and the draft stays one", async () => {
    const cookie = await signIn("Wrong");
    const path = await draft(cookie);
    const before = await stored(path);
    for (const submission of [null, {}, solutionOf(second)]) {
      const sent = publish(path, cookie, board, { submission });
      expect(await answerOf(sent)).toEqual(no("wrong"));
    }
    expect(await stored(path)).toEqual(before);
  });

  it("is refused when the request does not fit", async () => {
    const cookie = await signIn("Malformed");
    const path = await draft(cookie);
    const deep = JSON.parse("[".repeat(5000) + "]".repeat(5000));
    for (const change of [
      { data: null },
      { data: { ...(board.data as object), extra: 1 } },
      { data: deep },
      { submission: deep },
      { difficulty: "extreme" },
      { rev: 0 },
      { rev: undefined },
    ]) {
      const sent = publish(path, cookie, board, change);
      expect(await answerOf(sent)).toEqual(error(400, "bad-request"));
    }
    expect(notCreatable).toBeDefined();
    await set(path, "type", notCreatable);
    const other = allLevels.find((l) => l.type === notCreatable) as Level;
    const sent = publish(path, cookie, other);
    expect(await answerOf(sent)).toEqual(error(400, "bad-request"));
    expect(await stored(path)).toMatchObject({ status: "draft", data: null });
  });

  it("is refused as super hard, and the draft stays one", async () => {
    const cookie = await signIn("Super hard");
    const path = await draft(cookie);
    const before = await stored(path);
    const sent = publish(path, cookie, board, { difficulty: "superhard" });
    expect(await answerOf(sent)).toEqual(error(400, "bad-request"));
    expect(await stored(path)).toEqual(before);
  });

  it("is refused when it is based on an older rev", async () => {
    const cookie = await signIn("Older");
    const path = await draft(cookie);
    const save = { rev: 1, title: "Two", doc: { level: null } };
    expect((await put(path, save, cookie)).status).toBe(200);
    expect(await answerOf(publish(path, cookie))).toEqual(no("stale"));
    const sent = publish(path, cookie, board, { rev: 2 });
    expect(await answerOf(sent)).toEqual(OK);
  });

  it("answers the same request again, and writes once", async () => {
    const cookie = await signIn("Lost answer");
    const path = await draft(cookie);
    const both = [publish(path, cookie), publish(path, cookie)];
    expect(await Promise.all(both.map(answerOf))).toEqual([OK, OK]);
    // Would be today's again if it were written again.
    await set(path, "published_at", 1);
    const row = await stored(path);
    const again = publish(path, cookie, board, { rev: 7, difficulty: "hard" });
    expect(await answerOf(again)).toEqual(OK);
    expect(await stored(path)).toEqual(row);
  });

  it("is final: no save, no delete, no other board", async () => {
    const cookie = await signIn("Final");
    const path = await draft(cookie);
    expect(await answerOf(publish(path, cookie))).toEqual(OK);
    const other = boards.find(
      (l) => l.type === board.type && l !== board,
    ) as Level;
    const save = { rev: 1, title: "Two", doc: { level: null } };
    const all = [
      publish(path, cookie, other),
      put(path, save, cookie),
      del(path, {}, cookie),
    ];
    for (const sent of all) {
      expect(await answerOf(sent)).toEqual(error(409, "not-draft"));
    }
    await set(path, "status", "removed");
    const sent = publish(path, cookie);
    expect(await answerOf(sent)).toEqual(error(409, "not-draft"));
  });

  it("stops at the day's limit, withdrawn levels included", async () => {
    const cookie = await signIn("Busy");
    const paths: string[] = [];
    for (const level of boards.slice(0, MAX_PUBLISHED_A_DAY)) {
      const path = await draft(cookie, level);
      expect(await answerOf(publish(path, cookie, level))).toEqual(OK);
      paths.push(path);
    }
    const [first = ""] = paths;
    const level = boards[MAX_PUBLISHED_A_DAY] as Level;
    const path = await draft(cookie, level);
    const sixth = () => answerOf(publish(path, cookie, level));
    expect(await sixth()).toEqual(no("daily-limit"));
    expect((await post(`${first}/withdraw`, {}, cookie)).status).toBe(200);
    expect(await sixth()).toEqual(no("daily-limit"));
    const today = new Date().setUTCHours(0, 0, 0, 0);
    await set(first, "published_at", today);
    expect(await sixth()).toEqual(no("daily-limit"));
    await set(first, "published_at", today - 1);
    expect(await sixth()).toEqual(OK);
  });
});

describe("the same board again", () => {
  /** Every object's keys the other way round. */
  const turned = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(turned);
    if (typeof value !== "object" || value === null) return value;
    const entries = Object.entries(value).reverse();
    return Object.fromEntries(entries.map(([k, v]) => [k, turned(v)]));
  };

  it("is refused while the player's first one is published", async () => {
    const cookie = await signIn("Twice");
    // One with keys to turn round.
    const level = boards.find(
      (l) => Object.keys(l.data as object).length > 1,
    ) as Level;
    const first = await draft(cookie, level);
    const path = await draft(cookie, level);
    expect(await answerOf(publish(first, cookie, level))).toEqual(OK);
    const data = turned(level.data);
    expect(JSON.stringify(data)).not.toBe(JSON.stringify(level.data));
    for (const change of [{}, { data }]) {
      const sent = publish(path, cookie, level, change);
      expect(await answerOf(sent)).toEqual(no("published-before"));
    }
    const other = await signIn("Same idea");
    const theirs = await draft(other, level);
    expect(await answerOf(publish(theirs, other, level))).toEqual(OK);
    expect((await post(`${first}/withdraw`, {}, cookie)).status).toBe(200);
    expect(await answerOf(publish(path, cookie, level))).toEqual(OK);
  });

  it("is published once by two requests at the same time", async () => {
    const cookie = await signIn("At once");
    const paths = [await draft(cookie), await draft(cookie)];
    const answers = await Promise.all(
      paths.map((path) => answerOf(publish(path, cookie))),
    );
    expect(answers).toHaveLength(2);
    expect(answers).toEqual(
      expect.arrayContaining([OK, no("published-before")]),
    );
  });

  it("is refused by why the admin removed it", async () => {
    const cookie = await signIn("Removed");
    const other = await signIn("Someone else");
    const first = await draft(cookie);
    expect(await answerOf(publish(first, cookie))).toEqual(OK);
    await set(first, "status", "removed");
    const stopped = no("removed-before");
    for (const [reason, own, theirs] of [
      ["broken", stopped, stopped],
      ["other", stopped, stopped],
      ["copied", stopped, OK],
      ["offensive-title", OK, OK],
    ] as const) {
      await set(first, "removed_reason", reason);
      const answers = [
        await answerOf(publish(await draft(cookie), cookie)),
        await answerOf(publish(await draft(other), other)),
      ];
      expect([reason, ...answers]).toEqual([reason, own, theirs]);
      // The next reason starts without what this one let through.
      await testEnv.DB.prepare(
        "DELETE FROM creations WHERE status = 'published'",
      ).run();
    }
  });
});

describe("withdrawing", () => {
  it("takes a published level down for good, but not its copy", async () => {
    const cookie = await signIn("Withdraws");
    const path = await draft(cookie);
    const withdraw = () => answerOf(post(`${path}/withdraw`, {}, cookie));
    expect(await withdraw()).toEqual(error(409, "not-published"));
    expect(await answerOf(publish(path, cookie))).toEqual(OK);
    const { published_at } = (await stored(path)) ?? {};
    expect(await withdraw()).toEqual(OK);
    expect(await withdraw()).toEqual(OK);
    expect(await stored(path)).toMatchObject({
      status: "withdrawn",
      published_at,
    });
    const again = publish(path, cookie);
    expect(await answerOf(again)).toEqual(error(409, "not-draft"));
    const res = await post(`${path}/copy`, {}, cookie);
    const { id } = (await res.json()) as { id: string };
    const copy = `/api/creations/${id}`;
    expect(await answerOf(publish(copy, cookie))).toEqual(OK);
    await set(path, "status", "removed");
    expect(await withdraw()).toEqual(error(409, "not-published"));
  });
});

it("only the player publishes and withdraws a level", async () => {
  const ADMIN_PASSWORD = "test-only-password";
  const site = withEnv({
    DEV_LOGIN: "1",
    ADMIN_PASSWORD,
    ADMIN_LOGINS: { limit: async () => ({ success: true }) },
  });
  const login = { password: ADMIN_PASSWORD };
  const res = await post("/api/admin/login", login, "", site);
  const admin = cookieOf(res, "bf_admin") ?? "";
  // The admin is let in where the admin may be.
  const list = await get("/api/creations?as=admin", admin, site);
  expect(list.status).toBe(200);

  const owner = await signIn("Owner");
  const other = await signIn("Not the owner");
  const path = await draft(owner);
  expect((await stored(path))?.player_id).toBe(await idOf(owner));
  const both = async (at: string, cookie: string, query = "") => [
    await answerOf(post(`${at}/publish${query}`, bodyOf(board), cookie, site)),
    await answerOf(post(`${at}/withdraw${query}`, {}, cookie, site)),
  ];
  const noSession = Array(2).fill(error(401, "no-session"));
  const notFound = Array(2).fill(error(404, "not-found"));
  for (const status of ["draft", "published"]) {
    await set(path, "status", status);
    expect(await both(path, "")).toEqual(noSession);
    expect(await both(path, admin, "?as=admin")).toEqual(noSession);
    expect(await both(path, other)).toEqual(notFound);
    expect(await both("/api/creations/made-x", owner)).toEqual(notFound);
    expect(await stored(path)).toMatchObject({ status });
  }
});
