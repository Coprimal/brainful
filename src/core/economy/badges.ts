import { addDays, isDay, monthStart, weekStart } from "../day.ts";
import { doorsOpened } from "../doors.ts";
import type { Difficulty, LevelEntry, LocaleText } from "../level.ts";
import {
  type DaySolves,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trioComplete,
} from "./daily.ts";
import type { LedgerEntry } from "./ledger.ts";
import { STREAK_GOALS } from "./rules.ts";
import { freezeDays, streakOf } from "./streak.ts";

// Every badge is a count that reaches a goal, never "all levels", so a growing
// catalog takes no badge away and each one can show how far it is.

export type PlayerState = {
  /** Level id -> its first solve. */
  solves: Readonly<Record<string, { ms: number; hinted: boolean }>>;
  daySolves: DaySolves;
  ledger: readonly LedgerEntry[];
  /** Favorite level ids. */
  hearts: readonly string[];
  shares: number;
  levels: readonly LevelEntry[];
  /** Today's UTC day. */
  today: string;
};

export type BadgeGroup =
  | "first"
  | "total"
  | "type"
  | "difficulty"
  | "streak"
  | "daily"
  | "speed"
  | "skill"
  | "habit"
  | "collector";

export type Badge = {
  id: string;
  group: BadgeGroup;
  /** The puzzle type of a "type" badge; its name goes with `name`. */
  type?: string;
  name: LocaleText;
  /** The name of its picture in the client (src/client/badges/shapes.tsx). */
  icon: string;
  goal: number;
  count(state: PlayerState): number;
};

/** One badge per goal of the same count; `{n}` in the names is the goal. */
const tiers = (goals: readonly number[], badge: Omit<Badge, "goal">): Badge[] =>
  goals.map((goal) => ({
    ...badge,
    id: `${badge.id}-${goal}`,
    name: {
      en: badge.name.en.replace("{n}", String(goal)),
      vi: badge.name.vi.replace("{n}", String(goal)),
    },
    goal,
  }));

/** The badge for once, then "×n" for each higher goal. */
const firstThen = (
  goals: readonly number[],
  badge: Omit<Badge, "goal">,
): Badge[] => [
  { ...badge, goal: 1 },
  ...tiers(goals, {
    ...badge,
    name: { en: `${badge.name.en} ×{n}`, vi: `${badge.name.vi} ×{n}` },
  }),
];

const solvedLevels = (s: PlayerState) => s.levels.filter((l) => s.solves[l.id]);

/** The days played, each with the levels solved on it. */
const playedDays = (s: PlayerState) =>
  Object.entries(s.daySolves).filter(([d, ids]) => isDay(d) && ids.length > 0);

/** How many different `period`s (a day, its week) have a day passing `test`. */
const periodsWhere = (
  s: PlayerState,
  period: (day: string) => string,
  test: (day: string, done: readonly string[]) => boolean,
) =>
  new Set(
    playedDays(s)
      .filter(([d, done]) => test(d, done))
      .map(([d]) => period(d)),
  ).size;

const solvedPick =
  (pickOf: typeof puzzleOfDay, period: (day: string) => string) =>
  (s: PlayerState): number =>
    periodsWhere(s, period, (day, done) => {
      const level = pickOf(s.levels, day);
      return level !== null && done.includes(level.id);
    });

const sameDay = (day: string) => day;

/** The most of something in one day. */
const bestDay = (
  s: PlayerState,
  count: (done: readonly string[]) => number,
): number => Math.max(0, ...playedDays(s).map(([, done]) => count(done)));

/** Weeks (by their Monday) with every one of these days played. */
const fullWeeks =
  (from: number, to: number) =>
  (s: PlayerState): number => {
    const days = new Set(playedDays(s).map(([d]) => d));
    return [...new Set([...days].map(weekStart))].filter((monday) => {
      for (let i = from; i <= to; i++) {
        if (!days.has(addDays(monday, i))) return false;
      }
      return true;
    }).length;
  };

/** Different levels solved less than a week after they came out. */
function freshSolves(s: PlayerState): number {
  const added = new Map(s.levels.map((l) => [l.id, l.added]));
  const fresh = playedDays(s).flatMap(([day, done]) =>
    done.filter((id) => {
      const out = added.get(id);
      return out !== undefined && day >= out && day < addDays(out, 7);
    }),
  );
  return new Set(fresh).size;
}

const bought = (s: PlayerState, reason: LedgerEntry["reason"]) =>
  s.ledger.filter((e) => e.kind === "spend" && e.reason === reason).length;

const noHint = (s: PlayerState) =>
  solvedLevels(s).filter((l) => !s.solves[l.id].hinted);

const DIFFICULTY_NAMES: Readonly<Record<Difficulty, LocaleText>> = {
  easy: { en: "{n} easy levels", vi: "{n} màn dễ" },
  medium: { en: "{n} medium levels", vi: "{n} màn vừa" },
  hard: { en: "{n} hard levels", vi: "{n} màn khó" },
};

const DIFFICULTY_ICONS: Readonly<Record<Difficulty, string>> = {
  easy: "leaf",
  medium: "bolt",
  hard: "mountain",
};

/** Every badge, in display order; `types` are the puzzle types' names. */
export function badges(types: readonly string[]): Badge[] {
  return [
    {
      id: "first-solve",
      group: "first",
      name: { en: "First solve", vi: "Màn đầu tiên" },
      icon: "check",
      goal: 1,
      count: (s) => solvedLevels(s).length,
    },
    {
      id: "first-no-hint",
      group: "first",
      name: { en: "No hints needed", vi: "Không cần gợi ý" },
      icon: "bulb",
      goal: 1,
      count: (s) => noHint(s).length,
    },
    {
      id: "first-heart",
      group: "first",
      name: { en: "First favorite", vi: "Màn yêu thích đầu tiên" },
      icon: "heart",
      goal: 1,
      count: (s) => s.hearts.length,
    },
    {
      id: "first-share",
      group: "first",
      name: { en: "First challenge sent", vi: "Lần đầu thách đố" },
      icon: "share",
      goal: 1,
      count: (s) => s.shares,
    },
    ...tiers([10, 25, 50, 100, 250, 500, 1000], {
      id: "total",
      group: "total",
      name: { en: "{n} levels solved", vi: "Giải {n} màn" },
      icon: "trophy",
      count: (s) => solvedLevels(s).length,
    }),
    // Fixed goals, not the number of types: a new type takes no badge away.
    ...tiers([4, 8, 15, 30, 50], {
      id: "explorer",
      group: "total",
      name: { en: "{n} kinds of puzzle", vi: "Thử {n} loại trò chơi" },
      icon: "compass",
      count: (s) => new Set(solvedLevels(s).map((l) => l.type)).size,
    }),
    ...tiers([10, 25, 50, 100, 200], {
      id: "doors",
      group: "total",
      name: { en: "{n} doors opened", vi: "Mở {n} cánh cửa" },
      icon: "door",
      count: (s) => doorsOpened(s.solves),
    }),
    ...types.flatMap((type) =>
      tiers([1, 10, 25, 50, 100], {
        id: `type-${type}`,
        group: "type",
        type,
        name: { en: "{n} solved", vi: "Giải {n} màn" },
        icon: "badge",
        count: (s) => solvedLevels(s).filter((l) => l.type === type).length,
      }),
    ),
    ...(["easy", "medium", "hard"] as const).flatMap((difficulty) =>
      tiers([10, 50, 100, 250], {
        id: difficulty,
        group: "difficulty",
        name: DIFFICULTY_NAMES[difficulty],
        icon: DIFFICULTY_ICONS[difficulty],
        count: (s) =>
          solvedLevels(s).filter((l) => l.difficulty === difficulty).length,
      }),
    ),
    ...tiers(STREAK_GOALS, {
      id: "streak",
      group: "streak",
      name: { en: "{n}-day streak", vi: "Chuỗi {n} ngày" },
      icon: "flame",
      count: (s) =>
        streakOf(Object.keys(s.daySolves), freezeDays(s.ledger), s.today).best,
    }),
    ...firstThen([7, 30, 100, 365], {
      id: "daily",
      group: "daily",
      name: { en: "Puzzle of the Day", vi: "Câu đố trong ngày" },
      icon: "calendar",
      count: solvedPick(puzzleOfDay, sameDay),
    }),
    ...firstThen([7, 30, 100], {
      id: "trio",
      group: "daily",
      name: { en: "Daily trio", vi: "Bộ ba trong ngày" },
      icon: "trio",
      count: (s) =>
        periodsWhere(s, sameDay, (day) =>
          trioComplete(s.daySolves, s.levels, day),
        ),
    }),
    ...firstThen([4, 12, 52], {
      id: "week",
      group: "daily",
      name: { en: "Puzzle of the Week", vi: "Câu đố trong tuần" },
      icon: "crown",
      count: solvedPick(puzzleOfWeek, weekStart),
    }),
    ...firstThen([3, 6, 12], {
      id: "month",
      group: "daily",
      name: { en: "Puzzle of the Month", vi: "Câu đố trong tháng" },
      icon: "moon",
      count: solvedPick(puzzleOfMonth, monthStart),
    }),
    ...firstThen([10, 50], {
      id: "speed",
      group: "speed",
      name: { en: "Half the time to spare", vi: "Còn hơn nửa thời gian" },
      icon: "clock",
      count: (s) =>
        solvedLevels(s).filter(
          (l) =>
            l.timeLimit !== undefined && s.solves[l.id].ms < l.timeLimit * 500,
        ).length,
    }),
    ...firstThen([10, 50, 100], {
      id: "quick",
      group: "speed",
      name: { en: "Under a minute", vi: "Dưới một phút" },
      icon: "comet",
      count: (s) =>
        solvedLevels(s).filter((l) => s.solves[l.id].ms < 60_000).length,
    }),
    ...tiers([5, 25, 100], {
      id: "timed",
      group: "speed",
      name: { en: "{n} timed levels", vi: "{n} màn tính giờ" },
      icon: "hourglass",
      count: (s) =>
        solvedLevels(s).filter((l) => l.timeLimit !== undefined).length,
    }),
    ...tiers([10, 50, 100, 250], {
      id: "no-hint",
      group: "skill",
      name: { en: "{n} without a hint", vi: "{n} màn không gợi ý" },
      icon: "brain",
      count: (s) => noHint(s).length,
    }),
    ...tiers([5, 25, 100], {
      id: "brave",
      group: "skill",
      name: { en: "{n} hard, no hints", vi: "{n} màn khó không gợi ý" },
      icon: "shield",
      count: (s) => noHint(s).filter((l) => l.difficulty === "hard").length,
    }),
    ...firstThen([4, 8, 15, 30, 50], {
      id: "ladder",
      group: "skill",
      name: { en: "Easy to hard in a type", vi: "Đủ ba độ khó một loại" },
      icon: "stairs",
      count: (s) =>
        types.filter(
          (type) =>
            new Set(
              solvedLevels(s)
                .filter((l) => l.type === type)
                .map((l) => l.difficulty),
            ).size === 3,
        ).length,
    }),
    ...tiers([3, 5, 10, 20], {
      id: "burst",
      group: "habit",
      name: { en: "{n} levels in a day", vi: "{n} màn trong một ngày" },
      icon: "rocket",
      count: (s) => bestDay(s, (done) => new Set(done).size),
    }),
    ...tiers([3, 5, 8], {
      id: "mixer",
      group: "habit",
      name: { en: "{n} types in a day", vi: "{n} loại trong một ngày" },
      icon: "pinwheel",
      count: (s) => {
        const type = new Map(s.levels.map((l) => [l.id, l.type]));
        return bestDay(
          s,
          (done) => new Set(done.flatMap((id) => type.get(id) ?? [])).size,
        );
      },
    }),
    ...tiers([7, 30, 100, 365], {
      id: "days",
      group: "habit",
      name: { en: "{n} days played", vi: "Chơi {n} ngày" },
      icon: "sun",
      count: (s) => playedDays(s).length,
    }),
    ...firstThen([4, 12, 52], {
      id: "weekend",
      group: "habit",
      name: { en: "A full weekend", vi: "Trọn cuối tuần" },
      icon: "cup",
      count: fullWeeks(5, 6),
    }),
    ...firstThen([4, 12, 52], {
      id: "full-week",
      group: "habit",
      name: { en: "Every day of a week", vi: "Trọn một tuần" },
      icon: "target",
      count: fullWeeks(0, 6),
    }),
    ...firstThen([10, 50], {
      id: "fresh",
      group: "habit",
      name: { en: "Solved while new", vi: "Giải khi màn vừa ra" },
      icon: "gift",
      count: freshSolves,
    }),
    ...tiers([50, 200, 500, 1000, 2500], {
      id: "stars",
      group: "collector",
      name: { en: "{n} stars earned", vi: "Kiếm {n} sao" },
      icon: "star",
      count: (s) =>
        s.ledger.reduce((n, e) => n + (e.kind === "earn" ? e.amount : 0), 0),
    }),
    ...tiers([5, 20, 50], {
      id: "shares",
      group: "collector",
      name: { en: "{n} challenges sent", vi: "Thách đố {n} lần" },
      icon: "share",
      count: (s) => s.shares,
    }),
    ...firstThen([3], {
      id: "themes",
      group: "collector",
      name: { en: "Board theme", vi: "Chủ đề bàn chơi" },
      icon: "palette",
      count: (s) => bought(s, "theme"),
    }),
    {
      id: "first-freeze",
      group: "collector",
      name: { en: "First streak freeze", vi: "Lần đầu giữ chuỗi" },
      icon: "snowflake",
      goal: 1,
      count: (s) => bought(s, "freeze"),
    },
    {
      id: "archive",
      group: "collector",
      name: { en: "Archive unlocked", vi: "Mở kho lưu trữ" },
      icon: "key",
      goal: 1,
      count: (s) => bought(s, "archive"),
    },
    ...tiers([5, 10, 20, 50], {
      id: "hearts",
      group: "collector",
      name: { en: "{n} favorites", vi: "{n} màn yêu thích" },
      icon: "heart",
      count: (s) => s.hearts.length,
    }),
  ];
}

/** Every badge with the player's count; the goals of one count share it. */
export function badgeCounts(
  state: PlayerState,
  types: readonly string[],
): { badge: Badge; count: number }[] {
  const counts = new Map<Badge["count"], number>();
  return badges(types).map((badge) => {
    const count = counts.get(badge.count) ?? badge.count(state);
    counts.set(badge.count, count);
    return { badge, count };
  });
}

/** The ids of the badges the player has. */
export const earnedBadges = (
  state: PlayerState,
  types: readonly string[],
): string[] =>
  badgeCounts(state, types)
    .filter(({ badge, count }) => count >= badge.goal)
    .map(({ badge }) => badge.id);
