// Fake players for the local D1 of `pnpm dev`, so the leaderboards, the home
// page's top 5, each type's stats and the player count have something to show.
// Dated from now: run it again on another day. Only its own players (`fake-…`)
// are ever replaced. Run as `pnpm db:seed`, or `pnpm db:seed 130` for more of
// them (the boards' next pages); `--clear` only removes them. Four more have
// finished 0, 1, 2 and 26 IQ tests and can be signed in as, by the dev names
// `iq-0`, `iq-1`, `iq-2` and `iq-26`: whoever has these names is replaced too.
import { randomAvatar } from "../src/core/avatar.ts";
import { utcDay, weekStart } from "../src/core/day.ts";
import { doorId } from "../src/core/doors.ts";
import { random } from "../src/core/economy/daily.ts";
import { type LedgerEntry, solveEarn } from "../src/core/economy/ledger.ts";
import { earnFor } from "../src/core/economy/stars.ts";
import {
  difficultyOf,
  estimate,
  isLong,
  MODEL,
  nextStep,
  type Outcome,
  pickLevel,
  reach,
  SIZE,
} from "../src/core/iq.ts";
import { type Ranked, ranked } from "../src/core/level.ts";
import { cleanNickname, randomNickname } from "../src/core/nickname.ts";
import { levelType } from "../src/core/registry.ts";
import { limitOf, varies } from "../src/core/vary.ts";
import { readLevelFiles } from "./level-files.ts";
import { ROOT, withLocalDb } from "./local-db.ts";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

type Fake = {
  nickname: string;
  /** Levels solved in the weeks before, and in this one. */
  before: number;
  week: number;
  /** Seconds on today's Puzzle of the Day. */
  daily?: number;
  /** On the boards without the nickname and avatar. */
  anonymous?: true;
  /** Finished IQ tests, one a week up to last week; without it 1 to 12. */
  tests?: number;
};

// Some names are there to strain the layout: the longest allowed (24), one
// without a space, one letter, other scripts. "Minh Anh" and "Hoàng Long" tie.
// Two near the top are anonymous.
const FAKES: readonly Fake[] = [
  { nickname: "Nguyễn Thị Phương Thảo", before: 30, week: 6, daily: 48 },
  {
    nickname: "Matcha Otter 218",
    before: 22,
    week: 14,
    daily: 21,
    anonymous: true,
  },
  { nickname: "Minh Anh", before: 20, week: 9, daily: 75 },
  { nickname: "Hoàng Long", before: 20, week: 9, daily: 75 },
  { nickname: "WWWWWWWWWWWWWWWWWWWWWWWW", before: 14, week: 12, daily: 3725 },
  { nickname: "Turbo Koala 007", before: 24, week: 0 },
  { nickname: "🦊 Cáo Nhỏ 🦊", before: 5, week: 16, daily: 33 },
  { nickname: "Zoë", before: 12, week: 8, daily: 102 },
  { nickname: "Bà Ngoại Chơi Giải Đố", before: 18, week: 1, daily: 640 },
  { nickname: "さくら", before: 10, week: 7, daily: 57 },
  { nickname: "Neon Yeti 555", before: 15, week: 0 },
  { nickname: "K", before: 9, week: 5, daily: 88 },
  {
    nickname: "puzzle_master_2026",
    before: 0,
    week: 13,
    daily: 29,
    anonymous: true,
  },
  { nickname: "Trần Quốc Bảo", before: 8, week: 4 },
  { nickname: "Disco Domino 314", before: 10, week: 0 },
  { nickname: "Алиса", before: 4, week: 5, daily: 143 },
  { nickname: "Zen Penguin 042", before: 6, week: 2, daily: 260 },
  { nickname: "Tí", before: 0, week: 3 },
  { nickname: "Boba Rocket 900", before: 2, week: 0 },
  { nickname: "Người Mới", before: 0, week: 1, daily: 415 },
];

/** Those to sign in as: the nickname is the dev name too. */
const TESTERS: readonly Fake[] = [0, 1, 2, 26].map((tests) => ({
  nickname: `iq-${tests}`,
  before: 0,
  week: 0,
  tests,
}));

/** The ones above, then as many made-up ones as `count` still asks for. */
function fakes(count: number): Fake[] {
  const more = Array.from(
    { length: Math.max(0, count - FAKES.length) },
    (_, i) => ({
      nickname: randomNickname(),
      before: i % 17,
      week: 1 + (i % 11),
      daily: 40 + i * 7,
    }),
  );
  return [...FAKES, ...more];
}

const now = Date.now();
const today = utcDay(now);
const monday = Date.parse(weekStart(today));
// The first of every type, then the second…: each type's own board has players.
// One without a number is not published yet, so on no board of a type.
const levels = readLevelFiles(ROOT)
  .flatMap(({ file: { no, added = today, ...file } }) =>
    no === undefined ? [] : [{ ...file, no, added }],
  )
  .sort((a, b) => a.no - b.no);

/** One first solve per level, every third with a hint. */
function earns({ before, week }: Fake): LedgerEntry[] {
  return levels.slice(0, before + week).map(({ id, difficulty }, i) => {
    const at =
      i < before
        ? monday - (before - i) * DAY_MS
        : monday + Math.floor(((now - monday) * (i - before + 1)) / (week + 1));
    const hinted = i % 3 === 2;
    const stars = earnFor({
      difficulty,
      hinted,
      isDaily: false,
      firstSolve: true,
    });
    return solveEarn(id, stars.solve, at);
  });
}

type Next = () => number;
type Puzzle = {
  levelId: string;
  type: string;
  label: Ranked;
  difficulty: number;
  seed: string;
  limitS: number;
  issuedAt: number;
  startedAt: number;
  outcome: Outcome;
  durationMs: number;
};
type Test = {
  id: string;
  createdAt: number;
  finishedAt: number;
  puzzles: Puzzle[];
};

/** What a test can have, worked out once: `varies` is slow. */
const examLevels = levels.filter(ranked).filter((level) => {
  const exam = levelType(level.type)?.exam;
  return exam !== undefined && varies(exam, level);
});

const between = (next: Next, from: number, to: number) =>
  from + next() * (to - from);

/** A draw from the standard normal distribution (Box-Muller). */
const normal = (next: Next) =>
  Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());

/** Like the worker's `randomToken`, which makes the ids and the seeds. */
const token = (next: Next) =>
  Buffer.from(
    Array.from({ length: 32 }, () => Math.floor(next() * 256)),
  ).toString("base64url");

/** One draw from the model of src/core/iq.ts. */
function outcomeFor(ability: number, difficulty: number, next: Next): Outcome {
  const drawn = next();
  return [1, 2, 3].filter((k) => drawn < reach(ability, difficulty, k))
    .length as Outcome;
}

/** The shares of the limit that each outcome takes; 0 here is a skip. */
const SHARES = [
  [0.2, 0.95],
  [0.5, 1],
  [0.25, 0.5],
  [0.08, 0.25],
];

/** A time that fits the outcome: half of the unsolved ones ran out of it. */
function timeFor(outcome: Outcome, limitMs: number, next: Next): number {
  if (outcome === 0 && next() < 0.5) return limitMs;
  const [from, to] = SHARES[outcome];
  return Math.floor(limitMs * between(next, from, to));
}

/** A whole test as src/worker/iq.ts leaves it; adds to `met`, as it does. */
function playTest(
  ability: number,
  createdAt: number,
  met: Map<string, number>,
  next: Next,
): Test {
  const id = token(next);
  const puzzles: Puzzle[] = [];
  let at = createdAt;
  while (puzzles.length < SIZE) {
    const last = puzzles.at(-1);
    const level = pickLevel({
      levels: examLevels,
      wanted: last ? nextStep(last.label, last.outcome) : "medium",
      usedTypes: new Set(puzzles.map((p) => p.type)),
      met,
      solved: new Set(),
      canVary: () => true, // all of `examLevels` do
      barred: (l) => {
        const exam = levelType(l.type)?.exam;
        return (
          puzzles.some((p) => isLong(p.limitS)) &&
          exam !== undefined &&
          isLong(limitOf(exam, l))
        );
      },
      next,
    });
    const exam = level && levelType(level.type)?.exam;
    if (!level || !exam) throw new Error("db:seed: too few levels for a test");
    const limitS = limitOf(exam, level);
    const difficulty = difficultyOf(level);
    const outcome = outcomeFor(ability, difficulty, next);
    const durationMs = timeFor(outcome, limitS * 1000, next);
    const startedAt = at + Math.floor(between(next, 2000, 20_000));
    puzzles.push({
      levelId: level.id,
      type: level.type,
      label: level.difficulty,
      difficulty,
      seed: token(next),
      limitS,
      issuedAt: at,
      startedAt,
      outcome,
      durationMs,
    });
    met.set(level.id, startedAt);
    // A time-up is only seen after the 3 seconds of grace.
    at = startedAt + durationMs + (durationMs === limitS * 1000 ? 3500 : 0);
  }
  return { id, createdAt, finishedAt: at, puzzles };
}

/** The player's tests, oldest first: the same ones on every run of a week. */
function testsOf(player: string, tests?: number): Test[] {
  const next = random(`iq:${player}`);
  const ability = normal(next);
  const count = tests ?? Math.floor(between(next, 1, 13));
  const weeksAgo = tests === undefined ? Math.floor(between(next, 1, 4)) : 1;
  const met = new Map<string, number>();
  return Array.from({ length: count }, (_, i) => {
    const week = monday - (weeksAgo + count - 1 - i) * WEEK_MS;
    const at = week + Math.floor(between(next, 0, 6 * DAY_MS));
    return playTest(ability, at, met, next);
  });
}

await withLocalDb(async (db) => {
  // Its own players: the fake ones, and who signed in by one of the dev names
  // before there was a fake one for it.
  const names = TESTERS.map((t) => `'${t.nickname}'`).join();
  const identity = `provider = 'dev' AND provider_user_id IN (${names})`;
  const own = (column: string) =>
    `(${column} GLOB 'fake-*' OR ${column} IN
      (SELECT player_id FROM oauth_identities WHERE ${identity}))`;
  // Every table, as somebody may have played as one of them.
  const { results: tables } = await db
    .prepare(
      `SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c
       WHERE m.type = 'table' AND c.name = 'player_id'
         AND m.name <> 'oauth_identities'`,
    )
    .all<{ name: string }>();
  const clear = [
    `DELETE FROM iq_puzzles WHERE test_id IN
      (SELECT id FROM iq_tests WHERE ${own("player_id")})`,
    ...tables.map((t) => `DELETE FROM ${t.name} WHERE ${own("player_id")}`),
    `DELETE FROM players WHERE ${own("id")}`,
    // Last: the others look at it.
    `DELETE FROM oauth_identities WHERE ${own("player_id")}`,
  ].map((sql) => db.prepare(sql));
  if (process.argv.includes("--clear")) {
    await db.batch(clear);
    console.log("db:seed: fake players removed");
    return;
  }

  const addTest = (player: string, test: Test) => {
    const { id, createdAt, finishedAt, puzzles } = test;
    const { startedAt } = puzzles[0];
    const { theta, se } = estimate(puzzles);
    return [
      db
        .prepare(
          `INSERT INTO iq_tests (id, player_id, week, size, created_at,
             started_at, finished_at, theta, se, model)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          player,
          weekStart(utcDay(startedAt)),
          SIZE,
          createdAt,
          startedAt,
          finishedAt,
          theta,
          se,
          MODEL,
        ),
      // One statement for all of a test's: 130 players have some 9000 puzzles.
      db
        .prepare(
          `INSERT INTO iq_puzzles (test_id, n, level_id, type, label,
             difficulty, seed, limit_s, issued_at, started_at, outcome,
             duration_ms)
           SELECT ?1, key + 1, value->>'levelId', value->>'type',
             value->>'label', value->>'difficulty', value->>'seed',
             value->>'limitS', value->>'issuedAt', value->>'startedAt',
             value->>'outcome', value->>'durationMs' FROM json_each(?2)`,
        )
        .bind(id, JSON.stringify(puzzles)),
    ];
  };

  const players = [...fakes(Number(process.argv[2]) || 0), ...TESTERS];
  const add = players.flatMap((fake, i) => {
    const { nickname, daily, anonymous } = fake;
    if (cleanNickname(nickname) !== nickname) {
      throw new Error(`db:seed: not a valid nickname: ${nickname}`);
    }
    const tester = TESTERS.includes(fake);
    const id = `fake-${tester ? nickname : String(i + 1).padStart(2, "0")}`;
    const tests = testsOf(id, fake.tests);
    const createdAt = Math.min(
      monday - fake.before * DAY_MS,
      ...tests.map((t) => t.createdAt),
    );
    return [
      db
        .prepare(
          `INSERT INTO players (id, nickname, avatar, hidden, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(id, nickname, randomAvatar(), anonymous ? 1 : 0, createdAt),
      ...(tester
        ? [
            db
              .prepare(
                `INSERT INTO oauth_identities
                 (provider, provider_user_id, player_id, created_at)
                 VALUES ('dev', ?, ?, ?)`,
              )
              .bind(nickname, id, createdAt),
          ]
        : []),
      ...tests.flatMap((test) => addTest(id, test)),
      ...earns(fake).map((e) =>
        db
          .prepare(
            `INSERT INTO ledger
             (player_id, id, kind, amount, reason, level_id, day, at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(id, e.id, e.kind, e.amount, e.reason, e.levelId, e.day, e.at),
      ),
      // With every second level, the player's next door.
      ...earns(fake)
        .flatMap((e, n) =>
          n % 2 ? [e, { ...e, levelId: doorId((n + 1) / 2) }] : [e],
        )
        .map((e) =>
          db
            .prepare(
              `INSERT INTO solves
               (player_id, level_id, solved_at, duration_ms, hinted, submission)
               VALUES (?, ?, ?, 60000, 0, 'null')`,
            )
            .bind(id, e.levelId, e.at),
        ),
      // One in four lost first, not the same ones for everybody.
      ...earns(fake)
        .filter((_, n) => (n + i) % 4 === 0)
        .map((e) =>
          db
            .prepare(
              "INSERT INTO fails (player_id, level_id, at) VALUES (?, ?, ?)",
            )
            .bind(id, e.levelId, e.at),
        ),
      ...(daily
        ? [
            db
              .prepare(
                `INSERT INTO daily_times (day, player_id, duration_ms)
                 VALUES (?, ?, ?)`,
              )
              .bind(today, id, daily * 1000),
          ]
        : []),
    ];
  });
  await db.batch([...clear, ...add]); // one transaction: all or nothing
  console.log(`db:seed: ${players.length} fake players, dated ${today}`);
});
