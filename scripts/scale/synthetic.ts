// A full site made up for timing: every type with 300 generated levels, players
// who have played them for a month and for a year, and the plays of everybody.
// The same input always gives the same data, and nothing is read or written
// here. `node scripts/scale/synthetic.ts --summary --day 2026-12-31` counts it.
//
// No static import of a `node:` module or of a script that has one: a Worker
// may bundle this file.
import { ANIMALS, COLORS } from "../../src/core/avatar.ts";
import { addDays, isDay } from "../../src/core/day.ts";
import {
  type DaySolves,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  random,
  trio,
} from "../../src/core/economy/daily.ts";
import {
  archiveSpend,
  canSpend,
  hintSpend,
  type LedgerEntry,
} from "../../src/core/economy/ledger.ts";
import {
  ARCHIVE_PRICE,
  HINT_PRICE,
  typePrice,
} from "../../src/core/economy/rules.ts";
import { solveEntries, withSolve } from "../../src/core/economy/solve.ts";
import {
  DIFFICULTY_ORDER,
  Difficulty,
  type Level,
  type LevelEntry,
} from "../../src/core/level.ts";
import { GENERATED_FROM } from "../../src/core/level-id.ts";
import type { LevelRow } from "../../src/core/level-rows.ts";
import { cleanNickname } from "../../src/core/nickname.ts";
import { type LevelType, registry } from "../../src/core/registry.ts";
import { guesses } from "../../src/core/skill.ts";

// ---- levels ----------------------------------------------------------------

const PER_TYPE = 300;

/** How many levels of each band a release of 20 holds. */
const SHARES: Readonly<Record<Difficulty, number>> = {
  easy: 4,
  medium: 10,
  hard: 6,
  superhard: 0,
};
/** The same in a type with super hard levels. */
const SUPER_SHARES = { ...SHARES, hard: 4, superhard: 2 };

/** The bands of one release by `no`, each spread evenly over it. */
const bandsOf = (shares: Readonly<Record<Difficulty, number>>) =>
  Difficulty.options
    .flatMap((band) =>
      Array.from({ length: shares[band] }, (_, i) => ({
        band,
        due: (i + 0.5) / shares[band],
      })),
    )
    .sort((a, b) => a.due - b.due)
    .map(({ band }) => band);

/**
 * The day the `i`-th level (from 0) of the `t`-th type came out: the first 100
 * on two days, then 20 at a time. Within the 365 days before `day`.
 */
function addedOn(day: string, t: number, i: number): string {
  const start = addDays(day, -365);
  if (i < 60) return addDays(start, t % 7);
  if (i < 100) return addDays(start, 7 + (t % 7));
  return addDays(start, 30 + 33 * Math.floor((i - 100) / 20) + (t % 30));
}

/** A row of the table `levels` once it is published. */
export type SyntheticLevel = LevelRow & { added: string };

/**
 * 300 levels of every type, in the order of `no` within a type. `made` are the
 * stamped hand-made levels: each new one has the board of one of its type, of
 * its own band where there is one, so that a page can show it.
 */
export function catalogue({
  day,
  made,
}: {
  day: string;
  made: readonly Level[];
}): SyntheticLevel[] {
  return Object.entries<LevelType>(registry).flatMap(([type, lt], t) => {
    const boards = made.filter((l) => l.type === type);
    if (boards.length === 0) {
      throw new Error(`synthetic: no hand-made level of ${type} has a board`);
    }
    const next = random(`scale:levels:${type}`);
    const bands = bandsOf(lt.superhard ? SUPER_SHARES : SHARES);
    const rows = Array.from({ length: PER_TYPE }, (_, i) => {
      const difficulty = bands[i % bands.length];
      const alike = boards.filter((l) => l.difficulty === difficulty);
      const from = alike.length > 0 ? alike : boards;
      const board = from[Math.floor(next() * from.length)];
      const id = `gen-${type}-${String(i + 1).padStart(4, "0")}`;
      const { prompt, credit, data } = board;
      return {
        id,
        type,
        no: GENERATED_FROM + i,
        difficulty,
        timeLimit: lt.timed?.some((band) => band === difficulty)
          ? (board.timeLimit ?? 300)
          : undefined,
        // Every level of a band above all of the band below.
        effort: DIFFICULTY_ORDER[difficulty] * 10_000 + next() * 10_000,
        key: id,
        added: addedOn(day, t, i),
        level: { prompt, credit, data },
      };
    });
    const guess = guesses(rows);
    return rows.map((row) => ({
      ...row,
      // Never -0, which the database gives back as 0.
      guess: Math.round((guess.get(row.id) ?? 0) * 100) / 100 || 0,
    }));
  });
}

/**
 * The list a server holds with these levels: `all` of src/worker/catalogue.ts,
 * with the lists of src/core/level-rows.ts. `rows` are the published ones.
 */
export function serverList({
  made,
  rows,
}: {
  made: readonly Level[];
  rows: readonly SyntheticLevel[];
}): LevelEntry[] {
  return [
    ...made.map(({ id, type, difficulty, no, added, timeLimit, effort }) => ({
      id,
      type,
      difficulty,
      no,
      added,
      timeLimit,
      ...(effort === undefined ? {} : { effort }),
    })),
    ...rows
      .map(({ id, type, no, difficulty, added, timeLimit, guess }) => ({
        id,
        type,
        no,
        difficulty,
        added,
        ...(timeLimit === undefined ? {} : { timeLimit }),
        guess,
      }))
      .sort(
        (a, b) =>
          Number(a.type > b.type) - Number(a.type < b.type) ||
          DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty] ||
          a.no - b.no,
      ),
  ];
}

// ---- players ---------------------------------------------------------------

/** The player without a solve: only a database filled with this data has it. */
export const MARKER_ID = "scale-marker";

const CLONES = 40;

/**
 * Unsolved levels every player has left in each band of each type: after one
 * more solve still more than `LOW` of src/worker/release.ts, so that it does not
 * open the reserve.
 */
const LEFT = 7;

/** From one solve of a day to the next. */
const GAP_MS = 300_000;
/** The longest play; shorter than the gap. */
const PLAY_S = 240;

/**
 * A player's rows by table, with the names of the columns. `player_id` is left
 * out everywhere: it is the player's `id`, and clones share their rows.
 */
export type PlayerRows = {
  players: {
    nickname: string;
    avatar: string;
    hidden: 0;
    shares: number;
    created_at: number;
  }[];
  oauth_identities: {
    provider: "dev";
    provider_user_id: string;
    created_at: number;
  }[];
  solves: {
    level_id: string;
    solved_at: number;
    duration_ms: number;
    hinted: 0 | 1;
    submission: string;
  }[];
  day_solves: { day: string; level_id: string; imported: 0 }[];
  daily_times: { day: string; duration_ms: number }[];
  ledger: {
    id: string;
    kind: LedgerEntry["kind"];
    amount: number;
    reason: LedgerEntry["reason"];
    level_id: string | null;
    day: string;
    at: number;
    imported: 0;
  }[];
  fails: { level_id: string; at: number }[];
  favorites: { level_id: string; at: number }[];
};

/** `id` is also the name to sign in with on the dev site. */
export type SyntheticPlayer = { id: string; rows: PlayerRows };

type Game = Omit<PlayerRows, "players" | "oauth_identities">;

/**
 * The game of somebody who played on each of the `days` up to `day` and solved
 * `total` levels, two of them on the last day. Every solve leaves the rows that
 * `submitAttempt` of src/worker/attempts.ts writes.
 */
function play({
  name,
  day,
  days,
  total,
  buysArchive,
  levels,
}: {
  name: string;
  day: string;
  days: number;
  total: number;
  buysArchive: boolean;
  levels: readonly LevelEntry[];
}): Game {
  const next = random(`scale:player:${name}`);
  const slot = (l: LevelEntry) => `${l.type} ${l.difficulty}`;
  /** How many more levels of a band the player may solve. */
  const room = new Map<string, number>();
  for (const l of levels) room.set(slot(l), (room.get(slot(l)) ?? -LEFT) + 1);
  const mixed = levels
    .filter((l) => typePrice(l.type) === undefined)
    .map((level) => ({ level, luck: next() }))
    .sort((a, b) => a.luck - b.luck)
    .map(({ level }) => level);

  const ledger: LedgerEntry[] = [];
  const solves = new Map<string, Game["solves"][number]>();
  const dailyTimes: Game["daily_times"] = [];
  const fails: Game["fails"] = [];
  let daySolves: DaySolves = {};

  const isNew = (l: LevelEntry) =>
    !solves.has(l.id) && (room.get(slot(l)) ?? 0) > 0;
  const canPlay = (l: LevelEntry) => solves.has(l.id) || isNew(l);

  for (let i = 0; i < days; i++) {
    const today = addDays(day, i + 1 - days);
    const start = Date.parse(today);
    const daily = puzzleOfDay(levels, today);

    const solve = (level: LevelEntry, dailyDay?: string) => {
      const done = daySolves[today] ?? [];
      if (done.includes(level.id)) return;
      const at = start + (done.length + 1) * GAP_MS;
      const before = solves.get(level.id);
      let hinted = before?.hinted === 1;
      if (!before && next() < 0.15 && canSpend(ledger, HINT_PRICE)) {
        hinted = true;
        ledger.push(hintSpend(level.id, 1, at - 1000));
      }
      const limit = Math.min(level.timeLimit ?? PLAY_S, PLAY_S);
      const duration_ms = Math.floor((0.1 + 0.8 * next()) * limit * 1000);
      ledger.push(
        ...solveEntries(
          { level, at, hinted, dailyDay },
          { levels, daySolves, ledger, solved: before !== undefined },
        ),
      );
      daySolves = withSolve(daySolves, today, level.id);
      if (level.id === daily?.id) dailyTimes.push({ day: today, duration_ms });
      if (before) return;
      if (next() < 0.1) {
        fails.push({ level_id: level.id, at: at - PLAY_S * 1000 });
      }
      solves.set(level.id, {
        level_id: level.id,
        solved_at: at,
        duration_ms,
        hinted: hinted ? 1 : 0,
        submission: "null",
      });
      room.set(slot(level), (room.get(slot(level)) ?? 0) - 1);
    };

    const last = i === days - 1;
    if (!last) {
      // A pick solved on an earlier day is played again, as on the site.
      if (daily && next() < 0.85 && canPlay(daily)) solve(daily);
      if (next() < 0.45) {
        const three = trio(levels, today);
        if (three.every(canPlay)) for (const l of three) solve(l);
      }
      const week = next() < 0.15 ? puzzleOfWeek(levels, today) : null;
      if (week && canPlay(week)) solve(week);
      const month = next() < 0.05 ? puzzleOfMonth(levels, today) : null;
      if (month && canPlay(month)) solve(month);

      if (ledger.some((e) => e.id === "archive")) {
        const past = addDays(today, -1 - Math.floor(next() * i));
        const missed = next() < 0.7 ? puzzleOfDay(levels, past) : null;
        if (missed && isNew(missed)) solve(missed, past);
      } else if (buysArchive && canSpend(ledger, ARCHIVE_PRICE)) {
        // After the last solve of the day.
        ledger.push(archiveSpend(start + GAP_MS * 100));
      }
    }
    /** First solves by the end of today. */
    const due = last ? total : Math.round(((i + 1) * (total - 2)) / (days - 1));
    while (solves.size < due) {
      const level = mixed.find((l) => l.added <= today && isNew(l));
      if (!level) throw new Error(`synthetic: ${name} has no level left`);
      solve(level);
    }
  }

  return {
    solves: [...solves.values()],
    day_solves: Object.entries(daySolves).flatMap(([on, ids]) =>
      ids.map((level_id) => ({ day: on, level_id, imported: 0 as const })),
    ),
    daily_times: dailyTimes,
    ledger: ledger.map(({ levelId, ...entry }) => ({
      ...entry,
      level_id: levelId ?? null,
      imported: 0,
    })),
    fails,
    favorites: [...solves.values()]
      .filter((_, n) => n % 60 === 0)
      .map(({ level_id, solved_at }) => ({ level_id, at: solved_at })),
  };
}

const NO_GAME: Game = {
  solves: [],
  day_solves: [],
  daily_times: [],
  ledger: [],
  fails: [],
  favorites: [],
};

/** The player with this name, who joined at the start of the day `joined`. */
function playerOf(id: string, joined: string, game: Game): SyntheticPlayer {
  const nickname = cleanNickname(id);
  if (nickname === null) throw new Error(`synthetic: not a nickname: ${id}`);
  const next = random(`scale:avatar:${id}`);
  const animal = ANIMALS[Math.floor(next() * ANIMALS.length)];
  const color = COLORS[Math.floor(next() * COLORS.length)];
  const created_at = Date.parse(joined);
  return {
    id,
    rows: {
      players: [
        {
          nickname,
          avatar: `${animal}-${color}`,
          hidden: 0,
          shares: 0,
          created_at,
        },
      ],
      oauth_identities: [
        { provider: "dev", provider_user_id: nickname, created_at },
      ],
      ...game,
    },
  };
}

/**
 * `p30` and `p365`, who played on so many days up to `day`, each with 40 clones
 * (`p30-01` and on), and the marker. `levels` is the list their server holds
 * (`serverList`), for the daily picks they solved are worked out from it.
 */
export function players({
  day,
  levels,
}: {
  day: string;
  levels: readonly LevelEntry[];
}): SyntheticPlayer[] {
  const month = { name: "p30", days: 30, total: 300, buysArchive: false };
  const year = { name: "p365", days: 365, total: 3000, buysArchive: true };
  const played = [month, year].flatMap((plan) => {
    const game = play({ ...plan, day, levels });
    const trios = game.ledger.filter((e) => e.reason === "trio").length;
    if (
      plan === year &&
      (game.daily_times.length < 0.6 * plan.days || trios < 0.25 * plan.days)
    ) {
      throw new Error(
        `synthetic: ${plan.name} solved too few picks: ${game.daily_times.length} daily, ${trios} trios`,
      );
    }
    const clones = Array.from(
      { length: CLONES },
      (_, i) => `${plan.name}-${String(i + 1).padStart(2, "0")}`,
    );
    return [plan.name, ...clones].map((id) =>
      playerOf(id, addDays(day, 1 - plan.days), game),
    );
  });
  return [...played, playerOf(MARKER_ID, day, NO_GAME)];
}

// ---- what everybody did ----------------------------------------------------

/** How many of its starts end in a solve, about. */
const SOLVED: Readonly<Record<Difficulty, number>> = {
  easy: 0.85,
  medium: 0.65,
  hard: 0.45,
  superhard: 0.25,
};

/** A row of `level_counts` for each level, on no day's limit of reports. */
export function counts({ levels }: { levels: readonly LevelEntry[] }) {
  return levels.map(({ id, difficulty }) => {
    const next = random(`scale:counts:${id}`);
    const starts = 5 + Math.floor(next() * 200);
    const solves = Math.round(
      starts * (SOLVED[difficulty] + 0.2 * (next() - 0.5)),
    );
    const too_easy = Math.floor(solves * 0.1 * next());
    const too_hard = Math.floor(solves * 0.1 * next());
    const about_right = Math.floor(solves * 0.2 * next());
    return {
      level_id: id,
      difficulty,
      starts,
      solves,
      too_easy,
      about_right,
      too_hard,
      day: "",
      day_n: 0,
    };
  });
}

// ---- --summary -------------------------------------------------------------

async function summary(day: string) {
  const { fileURLToPath } = await import("node:url");
  const { readLevelFiles } = await import("../level-files.ts");
  const root = fileURLToPath(new URL("../..", import.meta.url));
  // Stamped levels only: one without a day is not published yet.
  const made = readLevelFiles(root).flatMap(({ file }) =>
    file.no === undefined || file.added === undefined
      ? []
      : [{ ...file, no: file.no, added: file.added }],
  );
  const rows = catalogue({ day, made });
  const all = players({ day, levels: serverList({ made, rows }) });
  const types = new Set(rows.map((l) => l.type)).size;
  const dates = new Set(rows.map((l) => l.added)).size;
  const hardest = rows.filter((l) => l.difficulty === "superhard").length;
  const said = ["p30", "p365"].map((id) => {
    const game = all.find((p) => p.id === id)?.rows;
    const played = new Set(game?.day_solves.map((s) => s.day)).size;
    return `${id}: ${game?.solves.length} solves, ${played} days`;
  });
  console.log(
    `synthetic: ${types} types x ${rows.length / types} = ${rows.length} levels, ${dates} added dates, ${hardest} super hard; ${said.join("; ")}`,
  );
}

// Only when run as a script. Told without node:url, which a Worker may lack.
if (
  typeof process !== "undefined" &&
  process.argv?.[1] !== undefined &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href
) {
  const [flag, name, day = ""] = process.argv.slice(2);
  if (flag !== "--summary" || name !== "--day" || !isDay(day)) {
    console.error(
      "Usage: node scripts/scale/synthetic.ts --summary --day <YYYY-MM-DD>",
    );
    process.exit(2);
  }
  await summary(day);
}
