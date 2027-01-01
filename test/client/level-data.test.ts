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
const MORE: typeof ANSWER = {
  version: 2,
  levels: [...ANSWER.levels, entry("gen-slide-0004", 104, "easy")],
};
const down = () => new Response("", { status: 503 });
/** What the site answers in place of the server when a route is missing. */
const page = () =>
  new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } });

/** The `/api/levels` addresses asked for, and what each of them answers. */
let asked: string[];
let answer: (type: string | null) => Response | Promise<Response>;
/** As the server does: only the levels of the type asked for. */
const listOf =
  ({ version, levels }: typeof ANSWER) =>
  (type: string | null) =>
    Response.json({ version, levels: levels.filter((l) => l.type === type) });

/** A page just opened: nothing in memory, what is stored stays. */
const open = () => {
  vi.resetModules();
  return import("../../src/client/level/data.ts");
};
const ids = (levels: readonly LevelEntry[]) => levels.map((l) => l.id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOON });
  asked = [];
  answer = listOf(ANSWER);
  vi.stubGlobal("fetch", async (path: string) => {
    if (path.startsWith("/api/levels")) {
      asked.push(path);
      return answer(new URL(path, "https://x.test").searchParams.get("type"));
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
    answer = listOf({ version: 3, levels: [superhard, ...ANSWER.levels] });
    const { typeLevels } = await open();
    expect(ids(await typeLevels("slide")).slice(-3)).toEqual([
      "s-2",
      "gen-slide-0003",
      "gen-slide-0006",
    ]);
  });

  it("ask once for a type, and not again while the list is new", async () => {
    const { typeLevels } = await open();
    const [list] = await Promise.all([
      typeLevels("slide"),
      typeLevels("slide"),
    ]);
    expect(await typeLevels("slide")).toBe(list);
    expect(asked).toEqual(["/api/levels?type=slide"]);
    expect(await typeLevels("gems")).toHaveLength(2);
    expect(asked).toEqual(["/api/levels?type=slide", "/api/levels?type=gems"]);
  });

  it("hand out an aged list at once, the new one later", async () => {
    const { typeLevels } = await open();
    const old = await typeLevels("slide");
    vi.setSystemTime(AGED);
    let arrive = (_: Response) => {};
    answer = () =>
      new Promise((done) => {
        arrive = done;
      });
    // The server has not answered yet.
    expect(await typeLevels("slide")).toBe(old);
    arrive(listOf(MORE)("slide"));
    await vi.waitFor(async () =>
      expect(ids(await typeLevels("slide"))).toContain("gen-slide-0004"),
    );
    expect(asked).toEqual(["/api/levels?type=slide", "/api/levels?type=slide"]);
  });

  it.each([
    ["fails", down],
    ["is not JSON", page],
  ])("reject as a whole when the answer %s", async (_, bad) => {
    answer = bad;
    const { typeLevels } = await open();
    await expect(typeLevels("slide")).rejects.toThrow();
  });

  it("fall back to this visit's list of the day alone when the server fails", async () => {
    localStorage.setItem("brainful.levels", "the copy of an earlier version");
    const { typeLevels } = await open();
    expect(localStorage.getItem("brainful.levels")).toBeNull();
    const list = await typeLevels("slide");
    answer = down;
    vi.setSystemTime(AGED);
    expect(await typeLevels("slide")).toBe(list);
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    expect(await typeLevels("slide")).toBe(list);
    await expect(typeLevels("gems")).rejects.toThrow();
    vi.setSystemTime(MIDNIGHT);
    await expect(typeLevels("slide")).rejects.toThrow();
  });

  it("are the files alone while the switch is off", async () => {
    vi.doMock("../../src/client/level/generated.ts", () => ({
      GENERATED: false,
    }));
    try {
      const { levelBody, typeLevels } = await open();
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
