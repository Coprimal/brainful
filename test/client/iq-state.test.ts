import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_KEY } from "../../src/client/store/account.ts";
import { storeKey } from "../../src/client/store/storage.ts";

const KEPT_KEY = storeKey("iq.answer");
const PUZZLE = { id: "t1", n: 3 };
const SOLUTION = { moves: "RRD" };
const KEPT = { testId: "t1", n: 3, submission: SOLUTION };

const done = [1, 0, 3].map((outcome) => ({ type: "maze", outcome, ms: 1 }));
const card = { type: "trail", limit: 60 };
const test = { id: "t1", size: 10, n: 4, closesAt: null, done, card };

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

/** A page of a signed-in player; `answers`: a status each, 0 is no network. */
async function open(answers: number[], syncs: number[] = []) {
  const log: string[] = [];
  const next: Record<string, number[]> = {
    "/api/iq/t1/answer": answers,
    "/api/progress": syncs,
  };
  const bodies: Record<string, unknown> = {
    "/api/iq/t1/answer": { ok: true, test, result: null },
    "/api/progress": { me: { id: "ann", nickname: "Ann" } },
    "/api/iq": {
      test,
      next: null,
      last: null,
      history: [],
      average: null,
      trend: null,
    },
  };
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    log.push(`${init.method} ${path}`);
    const status = next[path]?.shift() ?? 200;
    if (status === 0) throw new TypeError("offline");
    return Response.json(bodies[path] ?? {}, { status });
  });
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(bodies["/api/progress"]));
  vi.resetModules(); // the state reads who is signed in as it loads
  const state = await import("../../src/client/iq/state.ts");
  const sent = () => log.filter((l) => l.endsWith("/answer")).length;
  return { ...state, log, sent };
}
const kept = () => JSON.parse(sessionStorage.getItem(KEPT_KEY) ?? "null");
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("localStorage", memory());
  vi.stubGlobal("sessionStorage", memory());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("an answer to a puzzle of the test", () => {
  it("sends an answer until the server has it, and keeps it till then", async () => {
    const page = await open([0, 503, 200]);
    const reply = page.answerPuzzle(PUZZLE, SOLUTION, true);
    await pass(999);
    expect(page.sent()).toBe(1);
    await pass(1);
    expect(page.sent()).toBe(2);
    expect(kept()).toEqual(KEPT);
    await pass(2_000);
    expect(await reply).toEqual({ kind: "closed", outcome: 3, result: null });
    expect(page.sent()).toBe(3);
    expect(kept()).toBeNull();
  });

  it("keeps an answer over a lost session, but not for another account", async () => {
    const out = await open([401], [401]);
    expect(await out.answerPuzzle(PUZZLE, SOLUTION, true)).toEqual({
      kind: "signed-out",
    });
    expect(kept()).toEqual(KEPT);

    const other = await open([404]);
    expect(await other.answerPuzzle(PUZZLE, SOLUTION, true)).toEqual({
      kind: "gone",
    });
    expect(kept()).toBeNull();
  });

  it("sends a kept answer only once the server knows the player", async () => {
    sessionStorage.setItem(KEPT_KEY, JSON.stringify(KEPT));
    const cut = await open([], [0, 0, 0]);
    const failed = cut.loadIq();
    await pass(10_000);
    expect(await failed).toBe(false);
    expect(cut.sent()).toBe(0);
    expect(kept()).toEqual(KEPT);

    const page = await open([], [0, 200]);
    const loaded = page.loadIq();
    await pass(1_000);
    expect(await loaded).toBe(true);
    expect(page.log).toEqual([
      "GET /api/progress",
      "GET /api/progress",
      "POST /api/iq/t1/answer",
      "GET /api/iq",
    ]);
    expect(kept()).toBeNull();
  });
});
