import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { addDays, monthStart, utcDay } from "../../src/core/day.ts";
import {
  picksOf,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";
import type { Level, LevelEntry } from "../../src/core/level.ts";
import { insertLevel, refresh } from "../../src/core/level-rows.ts";
import type { MonthPicks, Own, Site } from "../../src/core/site.ts";
import { catalogue } from "../../src/worker/catalogue.ts";
import { allLevels } from "../../src/worker/levels.ts";
import { call, get, post } from "./helpers.ts";

// The real clock, and a type of its own for each case. The site keeps an answer
// for 30 s, also between the cases: each seeds before it asks, and the last one
// asks for a day and a month that no other case does.

const PAST = "2026-01-02";
const GUESS = 0.25;

/**
 * Copied from reserve-hidden.test.ts. Puts `count` levels of the type into D1,
 * all with the board of a hand-made one, and publishes the first `published` of
 * them on a past day.
 */
async function seed(type: string, count: number, published: number) {
  const made = allLevels.find((l) => l.type === type) as Level;
  const levels = Array.from({ length: count }, (_, i) => ({
    ...made,
    id: `gen-${type}-${String(i + 1).padStart(4, "0")}`,
    no: 101 + i,
  }));
  const rows = levels.map((level) =>
    insertLevel({ ...level, effort: 1, guess: GUESS, key: level.id, level }),
  );
  const release = {
    sql: "UPDATE levels SET added = ? WHERE type = ? AND no <= ?",
    params: [PAST, type, String(100 + published)],
  };
  await env.DB.batch(
    [...rows, release, ...refresh(type)].map(({ sql, params }) =>
      env.DB.prepare(sql).bind(...params),
    ),
  );
  return levels as [Level, ...Level[]];
}

/** All that an answer may say about a level: no `effort`, no `guess`. */
const entry = (level: LevelEntry | null) => {
  if (!level) return null;
  const { id, type, no, difficulty, added, timeLimit } = level;
  return { id, type, no, difficulty, added, timeLimit };
};

const read = async <T>(res: Response) => {
  expect(res.status).toBe(200);
  return (await res.json()) as T;
};

it("the site's counts and picks of today are the catalogue's", async () => {
  await seed("sums", 1, 1);
  const today = utcDay(Date.now());
  // The very objects the site reads: whichever levels are today's picks, they
  // have what no answer may say.
  const { all } = await catalogue(env);
  for (const level of all) {
    level.effort = 1;
    level.guess = GUESS;
  }
  const counts: Record<string, Record<string, number>> = {};
  for (const { type, difficulty } of all) {
    counts[type] ??= {};
    counts[type][difficulty] = (counts[type][difficulty] ?? 0) + 1;
  }
  const answer = await read<Site>(await get(`/api/site?day=${today}`));
  expect(answer.day).toBe(today);
  expect(answer.counts).toEqual(counts);
  expect(answer.picks).toEqual({
    daily: entry(puzzleOfDay(all, today)),
    trio: trio(all, today).map(entry),
    week: entry(puzzleOfWeek(all, today)),
    month: entry(puzzleOfMonth(all, today)),
  });
  for (const query of ["", "?day=today", `?day=${addDays(today, 1)}`]) {
    expect((await get(`/api/site${query}`)).status).toBe(400);
  }
});

it("a month lists the puzzle of each past day, never today's", async () => {
  await seed("latin", 1, 1);
  const today = utcDay(Date.now());
  const { all } = await catalogue(env);
  /** The days from `start` to the one before `end`, each with its puzzle. */
  const puzzles = (start: string, end: string) => {
    const days = [];
    for (let day = start; day < end; day = addDays(day, 1)) {
      days.push({ day, level: entry(puzzleOfDay(all, day)) });
    }
    return days;
  };
  const ask = async (day: string) =>
    read<MonthPicks>(await get(`/api/picks?month=${day.slice(0, 7)}`));

  const start = monthStart(today);
  const current = {
    month: today.slice(0, 7),
    first: PAST,
    days: puzzles(start, today),
  };
  expect(await ask(today)).toEqual(current);
  expect(await ask(addDays(start, 31))).toEqual(current);

  // On the 1st the current month has no past day.
  const before = monthStart(addDays(start, -1));
  const { month, days } = await ask(before);
  expect(month).toBe(before.slice(0, 7));
  expect(days).not.toEqual([]);
  expect(days).toEqual(puzzles(before, start));
});

it("a player's own levels are the published ones they ask for, and no other", async () => {
  const [open, reserve] = (await seed("pyramid", 2, 1)) as [Level, Level];
  const today = utcDay(Date.now());
  const yesterday = addDays(today, -1);
  const body = {
    ids: [reserve.id, open.id, "door-1", "unknown", open.id],
    days: [yesterday, today, addDays(today, 1)],
  };
  const res = await post("/api/own", body);
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  expect(await read<Own>(res)).toEqual({
    levels: [entry({ ...open, added: PAST })],
    picks: picksOf((await catalogue(env)).all, [yesterday, today]),
  });

  const ids = Array.from({ length: 5001 }, (_, i) => `unknown-${i}`);
  const most = { ids: ids.slice(1), days: [] };
  expect((await post("/api/own", most)).status).toBe(200);
  expect((await post("/api/own", { ids, days: [] })).status).toBe(400);

  const foreign = await call("/api/own", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(foreign.status).toBe(403);
});

it("a reserve level shows in none of the three", async () => {
  const [open, ...reserve] = await seed("sudoku6", 20, 1);
  const today = utcDay(Date.now());
  const yesterday = addDays(today, -1);
  const lastMonth = addDays(monthStart(today), -1);
  const month = addDays(monthStart(lastMonth), -1).slice(0, 7);

  const site = await get(`/api/site?day=${yesterday}`);
  const { counts } = await read<Site>(site.clone());
  const made = allLevels.filter(
    (l) => l.type === open.type && l.difficulty === open.difficulty,
  );
  expect(counts[open.type]?.[open.difficulty]).toBe(made.length + 1);

  const picks = await get(`/api/picks?month=${month}`);
  expect((await read<MonthPicks>(picks.clone())).month).toBe(month);

  const own = await post("/api/own", {
    ids: [open, ...reserve].map((l) => l.id),
    days: [yesterday, today],
  });
  const { levels } = await read<Own>(own.clone());
  expect(levels.map((l) => l.id)).toEqual([open.id]);

  for (const res of [site, picks, own]) {
    const text = await res.text();
    expect(reserve.filter((l) => text.includes(l.id))).toEqual([]);
  }
});
