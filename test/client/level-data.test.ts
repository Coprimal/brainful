import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Difficulty, LevelEntry } from "../../src/core/level.ts";

const NOON = Date.UTC(2026, 2, 10, 12);
const MIDNIGHT = Date.UTC(2026, 2, 11);
const AGED = NOON + 300_001;

const entry = (
  id: string,
  no: number,
  difficulty: Difficulty,
  type = "slide",
): LevelEntry => ({ id, type, no, difficulty, added: "2026-01-01" });

const FILES: Record<string, LevelEntry[]> = {
  slide: [
    entry("s-1", 1, "easy"),
    entry("s-3", 3, "easy"),
    entry("s-2", 2, "hard"),
  ],
  gems: [entry("g-1", 1, "easy", "gems")],
};
const ANSWER = {
  version: 1,
  levels: [
    entry("gen-gems-0001", 101, "easy", "gems"),
    entry("gen-slide-0005", 105, "easy"),
    entry("gen-slide-0002", 102, "easy"),
    entry("gen-slide-0001", 101, "medium"),
    entry("gen-slide-0003", 103, "hard"),
  ],
};
const MORE = {
  version: 2,
  levels: [...ANSWER.levels, entry("gen-slide-0004", 104, "easy")],
};
const down = () => new Response("", { status: 503 });
/** What the site answers in place of the server when a route is missing. */
const page = () =>
  new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } });

/** The `/api/levels` addresses asked for, and what each of them answers. */
let asked: string[];
let answer: () => Response | Promise<Response>;

/** A page just opened: nothing in memory, what is stored stays. */
const open = () => {
  vi.resetModules();
  return import("../../src/client/level/data.ts");
};
const ids = (levels: readonly LevelEntry[]) => levels.map((l) => l.id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOON });
  asked = [];
  answer = () => Response.json(ANSWER);
  vi.stubGlobal("fetch", async (path: string) => {
    if (path.startsWith("/api/levels")) {
      asked.push(path);
      return answer();
    }
    const type = /^\/data\/types\/(.+)\.json$/.exec(path)?.[1] ?? "";
    return Response.json(FILES[type] ?? []);
  });
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, text: string) => stored.set(key, text),
    removeItem: (key: string) => stored.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("level lists", () => {
  it("put a type's generated levels into its bands, by number", async () => {
    const { typeLevels } = await open();
    expect(ids(await typeLevels("slide"))).toEqual([
      "s-1",
      "s-3",
      "gen-slide-0002",
      "gen-slide-0005",
      "gen-slide-0001",
      "s-2",
      "gen-slide-0003",
    ]);
  });

  it("end with a type's super hard levels, whatever their number", async () => {
    const superhard = entry("gen-slide-0006", 4, "superhard");
    answer = () =>
      Response.json({ version: 3, levels: [superhard, ...ANSWER.levels] });
    const { typeLevels } = await open();
    expect(ids(await typeLevels("slide")).slice(-3)).toEqual([
      "s-2",
      "gen-slide-0003",
      "gen-slide-0006",
    ]);
  });

  it("ask once for all types, and not again while the list is new", async () => {
    const { allLevels, typeLevels } = await open();
    const [all] = await Promise.all([allLevels(), allLevels()]);
    expect(ids(all).sort()).toEqual(
      ids([...FILES.slide, ...FILES.gems, ...ANSWER.levels]).sort(),
    );
    expect(await typeLevels("gems")).toHaveLength(2);
    // The same array: the daily picks sort it once.
    expect(await allLevels()).toBe(all);
    expect(asked).toEqual(["/api/levels"]);
  });

  it("hand out an aged list at once, the new one later", async () => {
    const { allLevels, datedLevels, typeLevels } = await open();
    const old = await allLevels();
    vi.setSystemTime(AGED);
    let arrive = (_: Response) => {};
    answer = () =>
      new Promise((done) => {
        arrive = done;
      });
    // The server has not answered yet.
    expect(await allLevels()).toBe(old);
    expect(ids(await typeLevels("slide"))).not.toContain("gen-slide-0004");
    const renewed = datedLevels(true);
    arrive(Response.json(MORE));
    expect(ids((await renewed).levels)).toContain("gen-slide-0004");
    expect(ids(await typeLevels("slide"))).toContain("gen-slide-0004");
    expect(asked).toEqual(["/api/levels", "/api/levels"]);
  });

  it.each([
    ["fails", down],
    ["is not JSON", page],
  ])("reject as a whole when the answer %s", async (_, bad) => {
    answer = bad;
    const { allLevels, typeLevels } = await open();
    await expect(allLevels()).rejects.toThrow();
    await expect(typeLevels("slide")).rejects.toThrow();
  });

  it("use today's copy when the server fails, never an earlier day's", async () => {
    const all = await (await open()).allLevels();
    answer = down;
    const later = await open();
    expect(await later.allLevels()).toEqual(all);
    expect(await later.typeLevels("slide")).toHaveLength(7);

    vi.setSystemTime(MIDNIGHT);
    // Neither the list in memory nor the stored one.
    await expect(later.allLevels()).rejects.toThrow();
    const nextDay = await open();
    await expect(nextDay.allLevels()).rejects.toThrow();
    await expect(nextDay.typeLevels("slide")).rejects.toThrow();
  });

  it("are the files alone while the switch is off", async () => {
    vi.doMock("../../src/client/level/generated.ts", () => ({
      GENERATED: false,
    }));
    try {
      const { allLevels, levelBody, typeLevels } = await open();
      expect(ids(await allLevels()).sort()).toEqual([
        "g-1",
        "s-1",
        "s-2",
        "s-3",
      ]);
      expect(await typeLevels("slide")).toEqual(FILES.slide);
      await levelBody("gen-slide-0001");
      expect(asked).toEqual([]);
    } finally {
      vi.doUnmock("../../src/client/level/generated.ts");
    }
  });
});

it("a list is a day old from midnight UTC, aged after 300 seconds", async () => {
  const { staleness } = await open();
  expect(staleness(MIDNIGHT - 1, MIDNIGHT)).toBe("day");
  expect(staleness(NOON, NOON + 300_000)).toBeUndefined();
  expect(staleness(NOON, AGED)).toBe("age");
});
