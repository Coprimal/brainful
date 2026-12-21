import { isDay } from "../day.ts";
import type { Difficulty, LevelEntry, LocaleText } from "../level.ts";
import {
  type DaySolves,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trioComplete,
} from "./daily.ts";
import type { LedgerEntry } from "./ledger.ts";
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
  | "collector";

export type Badge = {
  id: string;
  group: BadgeGroup;
  /** The puzzle type of a "type" badge; its name goes with `name`. */
  type?: string;
  name: LocaleText;
  /** An icon name of the client. */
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

const solvedLevels = (s: PlayerState) => s.levels.filter((l) => s.solves[l.id]);

/** Days on which `test` holds for the levels solved that day. */
const daysWhere = (
  s: PlayerState,
  test: (day: string, done: readonly string[]) => boolean,
) =>
  Object.entries(s.daySolves).filter(([d, done]) => isDay(d) && test(d, done))
    .length;

const solvedPick =
  (pickOf: typeof puzzleOfDay) =>
  (s: PlayerState): number =>
    daysWhere(s, (day, done) => {
      const level = pickOf(s.levels, day);
      return level !== null && done.includes(level.id);
    });

const DIFFICULTY_NAMES: Readonly<Record<Difficulty, LocaleText>> = {
  easy: { en: "{n} easy levels", vi: "{n} màn dễ" },
  medium: { en: "{n} medium levels", vi: "{n} màn vừa" },
  hard: { en: "{n} hard levels", vi: "{n} màn khó" },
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
      count: (s) =>
        solvedLevels(s).filter((l) => !s.solves[l.id].hinted).length,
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
    ...tiers([25, 100, 500], {
      id: "total",
      group: "total",
      name: { en: "{n} levels solved", vi: "Giải {n} màn" },
      icon: "trophy",
      count: (s) => solvedLevels(s).length,
    }),
    {
      id: "explorer",
      group: "total",
      name: { en: "8 kinds of puzzle", vi: "Thử 8 loại trò chơi" },
      icon: "shuffle",
      goal: 8,
      count: (s) => new Set(solvedLevels(s).map((l) => l.type)).size,
    },
    ...types.flatMap((type) =>
      tiers([1, 10, 50], {
        id: `type-${type}`,
        group: "type",
        type,
        name: { en: "{n} solved", vi: "Giải {n} màn" },
        icon: "badge",
        count: (s) => solvedLevels(s).filter((l) => l.type === type).length,
      }),
    ),
    ...(["easy", "medium", "hard"] as const).flatMap((difficulty) =>
      tiers([10, 50, 100], {
        id: difficulty,
        group: "difficulty",
        name: DIFFICULTY_NAMES[difficulty],
        icon: "star",
        count: (s) =>
          solvedLevels(s).filter((l) => l.difficulty === difficulty).length,
      }),
    ),
    ...tiers([3, 7, 30, 100], {
      id: "streak",
      group: "streak",
      name: { en: "{n}-day streak", vi: "Chuỗi {n} ngày" },
      icon: "flame",
      count: (s) =>
        streakOf(Object.keys(s.daySolves), freezeDays(s.ledger), s.today).best,
    }),
    ...tiers([1, 7, 30], {
      id: "daily",
      group: "daily",
      name: { en: "Puzzle of the Day ×{n}", vi: "Câu đố trong ngày ×{n}" },
      icon: "calendar",
      count: solvedPick(puzzleOfDay),
    }),
    {
      id: "trio",
      group: "daily",
      name: { en: "Daily trio", vi: "Bộ ba trong ngày" },
      icon: "calendar",
      goal: 1,
      count: (s) =>
        daysWhere(s, (day) => trioComplete(s.daySolves, s.levels, day)),
    },
    {
      id: "week",
      group: "daily",
      name: { en: "Puzzle of the Week", vi: "Câu đố trong tuần" },
      icon: "calendar",
      goal: 1,
      count: solvedPick(puzzleOfWeek),
    },
    {
      id: "month",
      group: "daily",
      name: { en: "Puzzle of the Month", vi: "Câu đố trong tháng" },
      icon: "calendar",
      goal: 1,
      count: solvedPick(puzzleOfMonth),
    },
    {
      id: "speed",
      group: "speed",
      name: {
        en: "Half the time to spare",
        vi: "Còn hơn nửa thời gian",
      },
      icon: "clock",
      goal: 1,
      count: (s) =>
        solvedLevels(s).filter(
          (l) =>
            l.timeLimit !== undefined && s.solves[l.id].ms < l.timeLimit * 500,
        ).length,
    },
    ...tiers([5, 10, 20], {
      id: "hearts",
      group: "collector",
      name: { en: "{n} favorites", vi: "{n} màn yêu thích" },
      icon: "heart",
      count: (s) => s.hearts.length,
    }),
  ];
}

/** The ids of the badges the player has. */
export const earnedBadges = (
  state: PlayerState,
  types: readonly string[],
): string[] =>
  badges(types)
    .filter((b) => b.count(state) >= b.goal)
    .map((b) => b.id);
