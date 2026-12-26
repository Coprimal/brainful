import { env as testEnv } from "cloudflare:workers";
import { expect } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { levelType } from "../../src/core/registry.ts";
import worker from "../../src/worker/index.ts";
import { allLevels } from "../../src/worker/levels.ts";

// The whole worker, called as a browser on the app's own page would.

export const ORIGIN = "http://localhost:5173";
export const JSON_HEADERS = {
  Origin: ORIGIN,
  "Content-Type": "application/json",
};

export const withEnv = (over: Record<string, unknown> = {}) =>
  ({
    ...testEnv,
    // Never trips over the number of calls a test file makes.
    API_CALLS: { limit: async () => ({ success: true }) },
    SIGN_INS: { limit: async () => ({ success: true }) },
    ...over,
  }) as unknown as Env;
export const dev = withEnv({ DEV_LOGIN: "1" });

/** Does `meanwhile` after a way in was looked up, before its session starts. */
export const beforeSession = (meanwhile: () => Promise<unknown>) =>
  withEnv({
    DEV_LOGIN: "1",
    DB: {
      batch: (all: D1PreparedStatement[]) => testEnv.DB.batch(all),
      prepare(sql: string) {
        const statement = testEnv.DB.prepare(sql);
        if (!sql.includes("INSERT INTO sessions")) return statement;
        return {
          bind: (...values: unknown[]) => ({
            async run() {
              await meanwhile();
              return statement.bind(...values).run();
            },
          }),
        };
      },
    },
  });

export const call = (path: string, init?: RequestInit, env = dev) =>
  worker.fetch(new Request(`${ORIGIN}${path}`, init), env);

const send =
  (method: string) =>
  (path: string, body: unknown = {}, cookie = "", env = dev) =>
    call(
      path,
      {
        method,
        headers: { ...JSON_HEADERS, Cookie: cookie },
        body: JSON.stringify(body),
      },
      env,
    );
export const post = send("POST");
export const patch = send("PATCH");
export const put = send("PUT");
export const del = send("DELETE");
export const get = (path: string, cookie = "", env = dev) =>
  call(path, { headers: { Cookie: cookie } }, env);

/** The `name=value` of the response's cookie called `name`, if set. */
export const cookieOf = (res: Response, name: string) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${name}=`))
    ?.split(";")[0];

/** The session cookie of the test player with this name. */
export async function signIn(name: string): Promise<string> {
  const res = await post("/api/auth/dev", { name });
  expect(res.status).toBe(200);
  return cookieOf(res, "bf_session") ?? "";
}

export const idOf = async (cookie: string) =>
  ((await (await get("/api/me", cookie)).json()) as { id: string }).id;

export const solutionOf = (level: Level) =>
  levelType(level.type)?.solution(level.data);

/** Starts a play; its id. */
export async function startPlay(
  cookie: string,
  levelId: string,
  more: Record<string, unknown> = {},
): Promise<string> {
  const res = await post("/api/attempts", { levelId, ...more }, cookie);
  expect(res.status).toBe(200);
  return ((await res.json()) as { id: string }).id;
}

export const submit = async (
  cookie: string,
  id: string,
  submission: unknown,
  more: Record<string, unknown> = {},
) =>
  (
    await post(`/api/attempts/${id}/submit`, { submission, ...more }, cookie)
  ).json() as Promise<Record<string, unknown>>;

/** Plays a level to its solution. */
export const play = async (
  cookie: string,
  level: Level,
  more: Record<string, unknown> = {},
) => submit(cookie, await startPlay(cookie, level.id, more), solutionOf(level));

type Progress = {
  solves: Record<string, Record<string, unknown>>;
  daySolves: Record<string, string[]>;
  ledger: { id: string; amount: number }[];
  balance: number;
  hearts: string[];
  theme: string | null;
  shares: number;
};
export const progress = async (cookie: string) =>
  (await get("/api/progress", cookie)).json() as Promise<Progress>;

/** Gives a player stars, as an earlier solve would. */
export async function giveStars(cookie: string, amount: number) {
  await testEnv.DB.prepare(
    `INSERT INTO ledger (player_id, id, kind, amount, reason, day, at, imported)
     VALUES (?, 'earn:gift', 'earn', ?, 'solve', '2026-01-01', 0, 1)`,
  )
    .bind(await idOf(cookie), amount)
    .run();
}

/** Levels of the site that a player could have made. */
export const boards = allLevels.filter((l) => levelType(l.type)?.creatable);
export const board = boards[0] as Level;

/** A new draft of the level's type; its path. */
export const draft = async (cookie: string, { type, data }: Level = board) => {
  const body = { type, title: "One", doc: { level: data } };
  const res = await post("/api/creations", body, cookie);
  expect(res.status).toBe(200);
  return `/api/creations/${((await res.json()) as { id: string }).id}`;
};
export const bodyOf = (level: Level) => ({
  rev: 1,
  data: level.data,
  submission: solutionOf(level),
  difficulty: "medium",
});
export const publish = (
  path: string,
  cookie: string,
  level: Level = board,
  change: object = {},
) => post(`${path}/publish`, { ...bodyOf(level), ...change }, cookie);
