import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addDays } from "../../src/core/day.ts";
import { picksOf } from "../../src/core/economy/daily.ts";
import type { Difficulty, LevelEntry } from "../../src/core/level.ts";
import { monthOf, ownOf, siteOf } from "../../src/core/site.ts";

const TODAY = "2026-03-10";
const YESTERDAY = "2026-03-09";
const NOON = Date.parse(`${TODAY}T12:00:00Z`);

const BANDS: Difficulty[] = ["easy", "medium", "hard"];
const levelsOf = (type: string, prefix: string): LevelEntry[] =>
  BANDS.flatMap((difficulty, band) =>
    [1, 2, 3].map((n) => ({
      id: `${prefix}${type}-${band}${n}`,
      type,
      no: n,
      difficulty,
      added: "2026-01-01",
    })),
  );
const FILES: Record<string, LevelEntry[]> = {
  slide: levelsOf("slide", ""),
  gems: levelsOf("gems", ""),
};
/** What the server has: more than the files. */
const ALL = [
  ...Object.values(FILES).flat(),
  ...levelsOf("slide", "gen-"),
  ...levelsOf("gems", "gen-"),
];
const BY_ID = new Map(ALL.map((level) => [level.id, level]));

/** The requests to the server, and whether it answers them. */
let asked: { path: string; body?: { ids: string[]; days: string[] } }[];
let up: boolean;
/** The server's own day: it may be a little behind a device's. */
let serverDay: string;
/** Holds back the answer to a path. */
let wait: (path: string) => Promise<void> | undefined;

/** A page just opened: nothing in memory, what is stored stays. */
const open = () => {
  vi.resetModules();
  return import("../../src/client/level/site.ts");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOON });
  asked = [];
  up = true;
  serverDay = TODAY;
  wait = () => undefined;
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    const type = /^\/data\/types\/(.+)\.json$/.exec(path)?.[1];
    if (type) return Response.json(FILES[type] ?? []);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    asked.push({ path, body });
    if (!up) return new Response("", { status: 503 });
    await wait(path);
    if (path === "/api/own") {
      return Response.json(ownOf(BY_ID, ALL, body.ids, body.days, serverDay));
    }
    const query = new URL(path, "https://x.test").searchParams;
    if (path.startsWith("/api/picks")) {
      const month = query.get("month") ?? undefined;
      return Response.json(monthOf(ALL, month, serverDay));
    }
    return Response.json(siteOf(ALL, query.get("day") ?? ""));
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

it("uses today's copy of the site when the server fails, never an earlier day's", async () => {
  const before = await (await open()).site(TODAY);
  expect(before).toEqual(siteOf(ALL, TODAY));
  up = false;
  const later = await open();
  expect(await later.site(TODAY)).toEqual(before);

  const tomorrow = addDays(TODAY, 1);
  vi.setSystemTime(Date.parse(tomorrow));
  // Neither the one in memory nor the stored one.
  await expect(later.site(tomorrow)).rejects.toThrow();
  await expect((await open()).site(tomorrow)).rejects.toThrow();

  // Nor does one that comes late take the place of the new day's.
  up = true;
  let arrive = () => {};
  const held = new Promise<void>((done) => {
    arrive = done;
  });
  wait = (path) => (path.endsWith(TODAY) ? held : undefined);
  const page = await open();
  const late = page.site(TODAY);
  const next = await page.site(tomorrow);
  arrive();
  await late;
  up = false;
  asked = [];
  expect(await page.site(tomorrow)).toEqual(next);
  expect(asked).toEqual([]);
  expect(await (await open()).site(tomorrow)).toEqual(next);
});

it("an answer of the day before is not served again once the server has the new day", async () => {
  const { month } = await open();
  const last = async (name?: string) => (await month(name)).days.at(-1)?.day;
  // The device is past midnight, the server not yet.
  vi.setSystemTime(Date.parse("2026-03-11"));
  expect(await last()).toBe(YESTERDAY);
  serverDay = "2026-03-11";
  expect(await last()).toBe(TODAY);
  asked = [];
  expect(await last("2026-03")).toBe(TODAY);
  expect(asked).toEqual([]); // a whole month is kept

  // On the 1st the server answers with the month before.
  vi.setSystemTime(Date.parse("2026-04-01"));
  serverDay = "2026-03-31";
  expect((await month("2026-04")).month).toBe("2026-03");
  serverDay = "2026-04-01";
  expect((await month("2026-04")).month).toBe("2026-04");
  expect(await last("2026-03")).toBe("2026-03-31");
});

it("asks for a player's own levels only what it does not hold, and takes today's picks from the site's answer", async () => {
  const { ownFor, site } = await open();
  await site(TODAY);
  asked = [];
  const game = {
    // A door and a text that is no level's id are never sent.
    solves: { "gen-slide-01": {}, "door-1": {}, "Not an id": {} },
    daySolves: { [YESTERDAY]: ["gen-slide-01"], [TODAY]: ["slide-02"] },
    hearts: ["slide-02", "gone-1"],
  };
  const [own] = await Promise.all([ownFor(game), ownFor(game)]);
  expect(own).toEqual({
    levels: [BY_ID.get("gen-slide-01"), BY_ID.get("slide-02")],
    picks: picksOf(ALL, [YESTERDAY, TODAY]),
  });
  expect(asked).toEqual([
    {
      path: "/api/own",
      body: { ids: ["gen-slide-01", "slide-02", "gone-1"], days: [YESTERDAY] },
    },
  ]);

  // A solve, in a page opened again: the rest is in the copy.
  const again = await open();
  asked = [];
  const solved = { ...game, solves: { ...game.solves, "gems-11": {} } };
  expect((await again.ownFor(solved)).levels).toHaveLength(3);
  expect(asked).toEqual([
    { path: "/api/own", body: { ids: ["gems-11"], days: [] } },
  ]);
});

it("keeps the copy of a player's own levels for that player alone", async () => {
  const copy = () => localStorage.getItem("brainful.own");
  const openAs = async (id: string | null) => {
    const page = await open();
    page.setOwner(id);
    return page;
  };
  await (await openAs("a")).own(["slide-01"], []);
  asked = [];
  await (await openAs("a")).own(["slide-01"], []);
  expect(asked).toEqual([]);
  for (const next of ["b", null]) {
    await (await openAs("a")).own(["slide-01"], []);
    expect(copy()).toContain("slide-01");
    await openAs(next);
    expect(copy()).toBeNull();
  }
});

it("the game's store forgets the own levels when the player changes, not when one is confirmed", async () => {
  const me = { id: "a", nickname: "A", avatar: "", hidden: false };
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("fetch", async () => Response.json({ me }));
  localStorage.setItem("brainful.account.v1", JSON.stringify({ me }));
  const copy = JSON.stringify({
    owner: "a",
    day: TODAY,
    levels: [],
    picks: {},
  });
  localStorage.setItem("brainful.own", copy);
  await open();
  const { account } = await import("../../src/client/store/game.ts");
  await account.sync();
  expect(account.me()?.id).toBe("a");
  expect(localStorage.getItem("brainful.own")).toBe(copy);
  await account.signOut();
  expect(localStorage.getItem("brainful.own")).toBeNull();
});

it("an answer that comes after the player has changed is not stored", async () => {
  let arrive = () => {};
  const held = new Promise<void>((done) => {
    arrive = done;
  });
  wait = () => held;
  const { covers, forgetOwn, own, setOwner } = await open();
  setOwner("a");
  const late = own(["slide-01"], []);
  forgetOwn();
  setOwner("b");
  arrive();
  expect((await late).levels).toHaveLength(1);
  // Nor handed out to the next player.
  const game = { solves: { "slide-01": {} }, daySolves: {}, hearts: [] };
  expect(covers(await late, game)).toBe(false);
  expect(localStorage.getItem("brainful.own")).toBeNull();
  await own(["gems-11"], []);
  expect(localStorage.getItem("brainful.own")).not.toContain("slide-01");
});

it("own levels are not handed out before they cover the player's game", async () => {
  const { covers, forgetOwn, heldFor, ownFor } = await open();
  const gameOf = (...ids: string[]) => ({
    solves: Object.fromEntries(ids.map((id) => [id, {}])),
    // The day after the server's today: it comes back without picks.
    daySolves: ids.length > 0 ? { [addDays(TODAY, 1)]: ids } : {},
    hearts: [],
  });
  const answerTo = async (game: ReturnType<typeof gameOf>) => ({
    own: await ownFor(game),
    game,
  });
  const nobody = await answerTo(gameOf());
  const game = gameOf("slide-01", "door-1", "gone-1");
  expect(covers(nobody.own, nobody.game)).toBe(true);
  expect(heldFor(nobody, nobody, game)).toBeUndefined();

  const mine = await answerTo(game);
  expect(heldFor(nobody, mine, game)).toBe(mine.own);

  const solved = gameOf("slide-01", "door-1", "gone-1", "gems-11");
  expect(covers(mine.own, solved)).toBe(false);
  expect(heldFor(mine, mine, solved)).toBe(mine.own);
  const next = await answerTo(solved);
  expect(heldFor(mine, next, solved)).toBe(next.own);

  const another = gameOf("slide-01", "gems-12");
  expect(heldFor(next, next, another)).toBeUndefined();
  forgetOwn(); // another player, even one with the same levels
  expect(heldFor(next, next, solved)).toBeUndefined();
});

it("is the files alone while the switch is off", async () => {
  vi.doMock("../../src/client/level/generated.ts", () => ({
    GENERATED: false,
  }));
  try {
    const { covers, month, ownFor, site } = await open();
    const files = Object.values(FILES).flat();
    expect(await site(TODAY)).toEqual(siteOf(files, TODAY));
    expect(await month("2026-02")).toEqual(monthOf(files, "2026-02", TODAY));
    const game = {
      solves: { "slide-01": {}, "gen-slide-01": {} },
      daySolves: { [YESTERDAY]: ["slide-01"] },
      hearts: [],
    };
    const own = await ownFor(game);
    expect(own).toEqual({
      levels: [BY_ID.get("slide-01")],
      picks: picksOf(files, [YESTERDAY]),
    });
    expect(covers(own, game)).toBe(true);
    expect(asked).toEqual([]);
  } finally {
    vi.doUnmock("../../src/client/level/generated.ts");
  }
});
