import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";
import { addDays, utcDay } from "../../src/core/day.ts";
import {
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";
import { solveEarn } from "../../src/core/economy/ledger.ts";
import type { Level, LevelEntry } from "../../src/core/level.ts";
import { insertLevel, refresh } from "../../src/core/level-rows.ts";
import { catalogue } from "../../src/worker/catalogue.ts";
import { addEarns } from "../../src/worker/economy.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  BATCH,
  fewLeft,
  LOW,
  LOW_RESERVE,
  nearEnd,
  type Send,
} from "../../src/worker/release.ts";
import {
  idOf,
  play,
  post,
  progress,
  signIn,
  solutionOf,
  startPlay,
  withEnv,
} from "./helpers.ts";

// The real clock, because a release asks the database for its day, and a type
// of its own for each case: nothing can delete a published level between them.

const BANDS = ["easy", "medium", "hard"] as const;
const BAND = "medium";
/** Published levels of a type here: more than `LOW` + 2 in each band. */
const OPEN = BANDS.length * (LOW + 3);

const todayIs = () => utcDay(Date.now());
/** Long before today, and not yesterday, which a case releases for. */
const pastDay = (today: string) => addDays(today, -60);

/**
 * Puts `OPEN` levels of the type, published on a past day, and `reserve` more
 * into D1, all with the board of a hand-made one, the bands in turn. The ids
 * go down as the numbers go up, so an order by id would show.
 */
async function seed(type: string, reserve: number, today: string) {
  const made = allLevels.find((l) => l.type === type) as Level;
  const levels = Array.from({ length: OPEN + reserve }, (_, i) => ({
    ...made,
    id: `gen-${type}-${9999 - i}`,
    no: 101 + i,
    difficulty: BANDS[i % BANDS.length] as Level["difficulty"],
  }));
  const rows = levels.map((level) =>
    insertLevel({ ...level, effort: 1, guess: 0.25, key: level.id, level }),
  );
  const release = {
    sql: "UPDATE levels SET added = ? WHERE type = ? AND no <= ?",
    params: [pastDay(today), type, String(100 + OPEN)],
  };
  await env.DB.batch(
    [...rows, release, ...refresh(type)].map(({ sql, params }) =>
      env.DB.prepare(sql).bind(...params),
    ),
  );
  return levels.slice(0, OPEN);
}

/** The days the type's levels were released, by number; null in the reserve. */
const daysOf = async (type: string) =>
  (
    await env.DB.prepare("SELECT added FROM levels WHERE type = ? ORDER BY no")
      .bind(type)
      .all<{ added: string | null }>()
  ).results.map((row) => row.added);

/** What `daysOf` gives once `released` levels came out on `today`. */
const opened = (today: string, released: number, reserve: number) => [
  ...Array<string>(OPEN).fill(pastDay(today)),
  ...Array<string>(released).fill(today),
  ...Array<null>(reserve).fill(null),
];

/** Marks the levels as solved on a past day, as the ledger has it. */
async function markSolved(
  cookie: string,
  levels: readonly LevelEntry[],
  today: string,
) {
  const at = Date.parse(pastDay(today));
  const earns = levels.map((l) => solveEarn(l.id, 1, at));
  await addEarns(env, await idOf(cookie), earns).run();
}

/**
 * A new player who has solved all of the type's band but `left` levels, and
 * none of its other bands. Gives the cookie and those levels.
 */
async function nearlyDone(
  name: string,
  type: string,
  open: readonly Level[],
  left: number,
  today: string,
) {
  const cookie = await signIn(name);
  const rest = open.filter((l) => l.difficulty === BAND).slice(0, left);
  expect(rest).toHaveLength(left);
  const keep = new Set(rest.map((l) => l.id));
  // The hand-made levels of the band count too.
  const done = (await catalogue(env))
    .ofType(type)
    .filter((l) => l.difficulty === BAND && !keep.has(l.id));
  await markSolved(cookie, done, today);
  return { cookie, rest };
}

/** A sender that keeps the subjects. */
function outbox() {
  const subjects: string[] = [];
  const send: Send = async (subject) => {
    subjects.push(subject);
  };
  return { subjects, send };
}

const daysBetween = (first: string, last: string) => {
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
};

const PICKS = { puzzleOfDay, trio, puzzleOfWeek, puzzleOfMonth };

/** Every pick of the days, by its name. */
const picksOn = (levels: readonly LevelEntry[], days: readonly string[]) =>
  Object.fromEntries(
    Object.entries(PICKS).map(([name, pick]) => [
      name,
      days.map((day) => {
        const picked = pick(levels, day);
        return [picked].flat().map((l) => l?.id);
      }),
    ]),
  );

it("releases the next levels with the solve that leaves few in a band", async () => {
  const today = todayIs();
  const open = await seed("slide", BATCH + 25, today);
  const { cookie, rest } = await nearlyDone(
    "Near",
    "slide",
    open,
    LOW + 2,
    today,
  );
  const [first, second] = rest as [Level, Level];

  expect(await play(cookie, first)).toMatchObject({ ok: true });
  expect(await daysOf("slide")).toEqual(opened(today, 0, BATCH + 25));

  expect(await play(cookie, second)).toMatchObject({ ok: true });
  expect(await daysOf("slide")).toEqual(opened(today, BATCH, 25));
});

it("releases with a first solve in another band than the empty one", async () => {
  const today = todayIs();
  const open = await seed("sudoku6", BATCH, today);
  const { cookie } = await nearlyDone("Empty", "sudoku6", open, 0, today);
  const other = open.find((l) => l.difficulty !== BAND) as Level;

  expect(await play(cookie, other)).toMatchObject({ ok: true });
  expect(await daysOf("sudoku6")).toEqual(opened(today, BATCH, 0));
});

it("releases with a replay by a player who has solved the whole type", async () => {
  const today = todayIs();
  const [level] = await seed("nonogram", BATCH, today);
  const cookie = await signIn("Replay");
  await markSolved(cookie, (await catalogue(env)).ofType("nonogram"), today);

  expect(await play(cookie, level as Level)).toMatchObject({ ok: true });
  expect(await daysOf("nonogram")).toEqual(opened(today, BATCH, 0));
});

// Called directly: every type has hand-made levels of all three difficulties.
it("does not count a band without levels as near its end", () => {
  const levels = (count: number) =>
    ["easy", "hard"].flatMap((difficulty) =>
      Array.from({ length: count }, (_, i) => ({
        ...(allLevels[0] as Level),
        id: `${difficulty}-${i}`,
        difficulty: difficulty as Level["difficulty"],
      })),
    );
  expect(fewLeft(levels(LOW + 2), "easy-0", [])).toBe(false);
  expect(fewLeft(levels(LOW + 1), "easy-0", [])).toBe(true);
});

it("does not count the super hard band as near its end", () => {
  const levels = (difficulty: Level["difficulty"], count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...(allLevels[0] as Level),
      id: `${difficulty}-${i}`,
      difficulty,
    }));
  const open = [
    ...BANDS.flatMap((band) => levels(band, LOW + 2)),
    ...levels("superhard", 3),
  ];
  for (const solved of ["easy-0", "superhard-0"]) {
    expect(fewLeft(open, solved, []), solved).toBe(false);
  }
});

it("moves no pick up to the day of the release", async () => {
  const today = todayIs();
  await seed("sums", LOW_RESERVE + BATCH, today);
  const past = daysBetween(addDays(pastDay(today), -10), today);
  // A year, so that the few picks of the month cannot all stay by chance.
  const later = daysBetween(addDays(today, 1), addDays(today, 365));

  const { all: before } = await catalogue(env);
  await nearEnd(env, "sums", today, outbox().send);
  const { all: after } = await catalogue(env);
  expect(after).toHaveLength(before.length + BATCH);

  expect(picksOn(after, past)).toEqual(picksOn(before, past));
  // The new levels do take part from the next day on, in every pick.
  const [was, is] = [picksOn(before, later), picksOn(after, later)];
  for (const name of Object.keys(PICKS)) {
    expect(is[name], name).not.toEqual(was[name]);
  }
});

it("releases once a day, and never for a past day", async () => {
  const today = todayIs();
  // Above LOW_RESERVE all the time: this case is not about the notice.
  const reserve = LOW_RESERVE + 2 * BATCH;
  await seed("latin", reserve, today);
  const { send } = outbox();

  await nearEnd(env, "latin", addDays(today, -1), send);
  expect(await daysOf("latin")).toEqual(opened(today, 0, reserve));

  await nearEnd(env, "latin", today, send);
  expect(await daysOf("latin")).toEqual(opened(today, BATCH, reserve - BATCH));
  await nearEnd(env, "latin", today, send);
  expect(await daysOf("latin")).toEqual(opened(today, BATCH, reserve - BATCH));
});

it("tells the owner once a day when few levels are left", async () => {
  const today = todayIs();
  for (const [type, reserve, subjects] of [
    ["pyramid", LOW_RESERVE + 1 + BATCH, []],
    [
      "lights",
      50,
      [`Brainful: lights has ${50 - BATCH} levels left in reserve`],
    ],
    [
      "link",
      0,
      ["Brainful: link has no reserve left and a player is near the end"],
    ],
  ] as const) {
    await seed(type, reserve, today);
    const box = outbox();
    // The first call releases, and sends the number that is left after it.
    for (const _ of [1, 2, 3]) {
      await nearEnd(env, type, today, box.send);
      expect(box.subjects, type).toEqual(subjects);
    }
    const left = Math.max(0, reserve - BATCH);
    expect((await catalogue(env)).reserve.get(type), type).toBe(left);
  }
});

it("releases and tells once when two players are near the end together", async () => {
  const today = todayIs();
  await seed("maze", LOW_RESERVE + BATCH, today);
  const { subjects, send } = outbox();
  await Promise.all([
    nearEnd(env, "maze", today, send),
    nearEnd(env, "maze", today, send),
  ]);
  expect(await daysOf("maze")).toEqual(opened(today, BATCH, LOW_RESERVE));
  expect(subjects).toEqual([
    `Brainful: maze has ${LOW_RESERVE} levels left in reserve`,
  ]);
});

it("counts a solve also when the mail fails", async () => {
  const today = todayIs();
  const fail = async () => {
    throw new Error("mail is down");
  };
  await seed("mines", 0, today);
  await expect(nearEnd(env, "mines", today, fail)).rejects.toThrow(
    "mail is down",
  );

  const open = await seed("fence", BATCH, today);
  const { cookie, rest } = await nearlyDone(
    "Mail",
    "fence",
    open,
    LOW + 1,
    today,
  );
  const [level] = rest as [Level];
  const id = await startPlay(cookie, level.id);
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const NOTICES = { send: vi.fn(fail) };
  const res = await post(
    `/api/attempts/${id}/submit`,
    { submission: solutionOf(level) },
    cookie,
    withEnv({ NOTICES, NOTICE_TO: "owner, other", NOTICE_FROM: "site" }),
  );
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true });
  expect(NOTICES.send).toHaveBeenCalledOnce();
  expect(NOTICES.send).toHaveBeenCalledWith(
    expect.objectContaining({ from: "site", to: ["owner", "other"] }),
  );
  expect(logged).toHaveBeenCalledWith(expect.stringContaining("mail is down"));
  logged.mockRestore();
  expect((await progress(cookie)).solves).toHaveProperty(level.id);
  expect(await daysOf("fence")).toEqual(opened(today, BATCH, 0));
});
