// Fake players for the local D1 of `pnpm dev`, so the leaderboards, the home
// page's top 5, each type's stats and the player count have something to show.
// Dated from now: run it again on another day. Only its own players (`fake-…`)
// are ever replaced. Run as `pnpm db:seed`, or `pnpm db:seed 130` for more of
// them (the boards' next pages); `--clear` only removes them.
import { randomAvatar } from "../src/core/avatar.ts";
import { utcDay, weekStart } from "../src/core/day.ts";
import { type LedgerEntry, solveEarn } from "../src/core/economy/ledger.ts";
import { earnFor } from "../src/core/economy/stars.ts";
import { cleanNickname, randomNickname } from "../src/core/nickname.ts";
import { readLevelFiles } from "./level-files.ts";
import { ROOT, withLocalDb } from "./local-db.ts";

const DAY_MS = 86_400_000;

type Fake = {
  nickname: string;
  /** Levels solved in the weeks before, and in this one. */
  before: number;
  week: number;
  /** Seconds on today's Puzzle of the Day. */
  daily?: number;
  /** On the boards without the nickname and avatar. */
  anonymous?: true;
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
  .flatMap(({ file: { id, difficulty, no } }) =>
    no === undefined ? [] : [{ id, difficulty, no }],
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

await withLocalDb(async (db) => {
  const clear = [
    "DELETE FROM players WHERE id GLOB 'fake-*'",
    ...["ledger", "solves", "fails", "daily_times"].map(
      (table) => `DELETE FROM ${table} WHERE player_id GLOB 'fake-*'`,
    ),
  ].map((sql) => db.prepare(sql));
  if (process.argv.includes("--clear")) {
    await db.batch(clear);
    console.log("db:seed: fake players removed");
    return;
  }
  const players = fakes(Number(process.argv[2]) || 0);
  const add = players.flatMap((fake, i) => {
    const { nickname, daily, anonymous } = fake;
    if (cleanNickname(nickname) !== nickname) {
      throw new Error(`db:seed: not a valid nickname: ${nickname}`);
    }
    const id = `fake-${String(i + 1).padStart(2, "0")}`;
    return [
      db
        .prepare(
          `INSERT INTO players (id, nickname, avatar, hidden, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          nickname,
          randomAvatar(),
          anonymous ? 1 : 0,
          monday - fake.before * DAY_MS,
        ),
      ...earns(fake).map((e) =>
        db
          .prepare(
            `INSERT INTO ledger
             (player_id, id, kind, amount, reason, level_id, day, at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(id, e.id, e.kind, e.amount, e.reason, e.levelId, e.day, e.at),
      ),
      ...earns(fake).map((e) =>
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
