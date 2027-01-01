import { addDays, isDay, monthStart, weekStart } from "../day.ts";
import { doorId } from "../doors.ts";
import type { Difficulty, LevelEntry, LocaleText, Ranked } from "../level.ts";
import {
  type DayPicks,
  type DaySolves,
  type Picks,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "./daily.ts";
import type { LedgerEntry } from "./ledger.ts";
import { STREAK_GOALS } from "./rules.ts";
import { freezeDays, streakOf } from "./streak.ts";

// Every badge is a count that reaches a goal, never "all levels", so a growing
// catalog takes no badge away and each one can show how far it is. The counts
// are added up by a tally, one event at a time: walking the player again for
// every badge takes far too long with a full catalog.

type FirstSolve = { ms: number; hinted: boolean };

export type PlayerState = {
  /** Level id -> its first solve. */
  solves: Readonly<Record<string, FirstSolve>>;
  daySolves: DaySolves;
  ledger: readonly LedgerEntry[];
  /** Favorite level ids. */
  hearts: readonly string[];
  shares: number;
  /** All levels; with `picks`, those in `solves` and `daySolves` are enough. */
  levels: readonly LevelEntry[];
  /**
   * The picks of every day in `daySolves`, when `levels` is not the whole list:
   * a day that is not in it has none. Without it they are worked out.
   */
  picks?: Picks;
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
  /** `{n}` in it is the goal. */
  name: LocaleText;
  /** Its goal goes after the name, "×7": the badge for once has the same name. */
  times?: true;
  /** The name of its picture in the client (src/client/badges/shapes.tsx). */
  icon: string;
  goal: number;
  /** The badges of one count share the function. */
  count(tally: Tally): number;
};

/** One badge per goal of the same count. */
const tiers = (goals: readonly number[], badge: Omit<Badge, "goal">): Badge[] =>
  goals.map((goal) => ({ ...badge, id: `${badge.id}-${goal}`, goal }));

/** The badge for once, then "×n" for each higher goal. */
const firstThen = (
  goals: readonly number[],
  badge: Omit<Badge, "goal">,
): Badge[] => [
  { ...badge, goal: 1 },
  ...tiers(goals, { ...badge, times: true }),
];

/** What the badges count, so far. */
export type Tally = {
  /** Solved levels that are in the list. */
  solved: number;
  noHint: number;
  /** Hard ones without a hint. */
  brave: number;
  timed: number;
  /** In less than half their time. */
  speedy: number;
  /** In less than a minute. */
  quick: number;
  types: Map<string, number>;
  difficulties: Map<Difficulty, number>;
  /** The types with a solved level of each ranked difficulty. */
  ladders: Set<string>;
  doors: number;
  /** Days with a solve. */
  days: number;
  weekends: number;
  fullWeeks: number;
  /** The most different levels in one day, and the most types. */
  burst: number;
  mixer: number;
  /** The days, weeks and months whose pick was solved in time. */
  daily: Set<string>;
  trio: Set<string>;
  week: Set<string>;
  month: Set<string>;
  /** Levels solved less than a week after they came out. */
  fresh: Set<string>;
  stars: number;
  bought: Map<LedgerEntry["reason"], number>;
  hearts: number;
  shares: number;
  /**
   * The best streak. A freeze joins two runs, so it cannot be added up event by
   * event: who feeds the tally works it out with `streakOf`.
   */
  streak: number;
};

/** What the tally keeps of a day with a solve. */
type Played = {
  done: Set<string>;
  types: Set<string>;
  week: string;
  month: string;
  /** Levels added from this day on are new. */
  freshFrom: string;
  picks: Omit<DayPicks, "trio">;
  /** Looked up with the third level: it is most of the work of a day. */
  trio?: readonly string[];
};

const NO_PICKS: DayPicks = { daily: null, trio: [], week: null, month: null };

const addTo = <K>(counts: Map<K, number>, key: K) =>
  counts.set(key, (counts.get(key) ?? 0) + 1);

/**
 * An empty tally, and what feeds it: each event once, in any order. The ids
 * have to be in the `solves` or the `daySolves` of the state.
 */
export function tallyOf(state: Omit<PlayerState, "ledger" | "today">) {
  const { levels, picks } = state;
  const touched = new Set(Object.keys(state.solves));
  for (const ids of Object.values(state.daySolves)) {
    for (const id of ids) touched.add(id);
  }
  const known = new Map<string, LevelEntry>();
  for (const level of levels) {
    if (touched.has(level.id)) known.set(level.id, level);
  }

  const tally: Tally = {
    solved: 0,
    noHint: 0,
    brave: 0,
    timed: 0,
    speedy: 0,
    quick: 0,
    types: new Map(),
    difficulties: new Map(),
    ladders: new Set(),
    doors: 0,
    days: 0,
    weekends: 0,
    fullWeeks: 0,
    burst: 0,
    mixer: 0,
    daily: new Set(),
    trio: new Set(),
    week: new Set(),
    month: new Set(),
    fresh: new Set(),
    stars: 0,
    bought: new Map(),
    hearts: state.hearts.length,
    shares: state.shares,
    streak: 0,
  };
  /** The solved ids that are no level of the list: the doors among them. */
  const others = new Set<string>();
  /** Type -> its solved ranked difficulties. */
  const ranks = new Map<string, Set<Difficulty>>();
  const played = new Map<string, Played>();
  /** Monday -> how many days of its week were played, and of its weekend. */
  const weeks = new Map<string, { days: number; weekend: number }>();

  /** The first solve of a level. */
  function solve(id: string, { ms, hinted }: FirstSolve) {
    const level = known.get(id);
    if (!level) {
      others.add(id);
      while (others.has(doorId(tally.doors + 1))) tally.doors++;
      return;
    }
    const { type, difficulty, timeLimit } = level;
    tally.solved++;
    if (!hinted) tally.noHint++;
    if (!hinted && difficulty === "hard") tally.brave++;
    if (timeLimit !== undefined) tally.timed++;
    if (timeLimit !== undefined && ms < timeLimit * 500) tally.speedy++;
    if (ms < 60_000) tally.quick++;
    addTo(tally.types, type);
    addTo(tally.difficulties, difficulty);
    if (difficulty in DIFFICULTY_NAMES) {
      const solved = ranks.get(type) ?? new Set();
      ranks.set(type, solved.add(difficulty));
      if (solved.size === 3) tally.ladders.add(type);
    }
  }

  function open(day: string): Played {
    const week = weekStart(day);
    const { days, weekend } = weeks.get(week) ?? { days: 0, weekend: 0 };
    const now = {
      days: days + 1,
      weekend: weekend + (day >= addDays(week, 5) ? 1 : 0),
    };
    weeks.set(week, now);
    tally.days++;
    if (now.days === 7) tally.fullWeeks++;
    if (now.weekend === 2 && weekend === 1) tally.weekends++;
    return {
      done: new Set(),
      types: new Set(),
      week,
      month: monthStart(day),
      freshFrom: addDays(day, -6),
      // Each day's own: in the week and the month of the first hard levels
      // only the days from then on have a pick.
      picks: picks
        ? (picks[day] ?? NO_PICKS)
        : {
            daily: puzzleOfDay(levels, day)?.id ?? null,
            week: puzzleOfWeek(levels, day)?.id ?? null,
            month: puzzleOfMonth(levels, day)?.id ?? null,
          },
    };
  }

  /** A solve of a level on a day, the first one or not. */
  function play(day: string, id: string) {
    let on = played.get(day);
    if (!on) {
      if (!isDay(day)) return;
      on = open(day);
      played.set(day, on);
    }
    const { done, types } = on;
    if (done.has(id)) return;
    done.add(id);
    tally.burst = Math.max(tally.burst, done.size);
    const level = known.get(id);
    if (level) {
      types.add(level.type);
      tally.mixer = Math.max(tally.mixer, types.size);
      if (level.added <= day && level.added >= on.freshFrom) {
        tally.fresh.add(id);
      }
    }
    if (id === on.picks.daily) tally.daily.add(day);
    if (id === on.picks.week) tally.week.add(on.week);
    if (id === on.picks.month) tally.month.add(on.month);
    if (done.size < 3) return;
    on.trio ??= picks
      ? (picks[day] ?? NO_PICKS).trio
      : trio(levels, day).map((l) => l.id);
    if (on.trio.length === 3 && on.trio.every((pick) => done.has(pick))) {
      tally.trio.add(day);
    }
  }

  /** A row of the ledger. */
  function pay({ kind, amount, reason }: LedgerEntry) {
    if (kind === "earn") tally.stars += amount;
    else addTo(tally.bought, reason);
  }

  return { tally, solve, play, pay };
}

const DIFFICULTY_NAMES: Readonly<Record<Ranked, LocaleText>> = {
  easy: { en: "{n} easy levels", vi: "{n} màn dễ" },
  medium: { en: "{n} medium levels", vi: "{n} màn vừa" },
  hard: { en: "{n} hard levels", vi: "{n} màn khó" },
};

const DIFFICULTY_ICONS: Readonly<Record<Ranked, string>> = {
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
      count: (t) => t.solved,
    },
    {
      id: "first-no-hint",
      group: "first",
      name: { en: "No hints needed", vi: "Không cần gợi ý" },
      icon: "bulb",
      goal: 1,
      count: (t) => t.noHint,
    },
    {
      id: "first-heart",
      group: "first",
      name: { en: "First favorite", vi: "Màn yêu thích đầu tiên" },
      icon: "heart",
      goal: 1,
      count: (t) => t.hearts,
    },
    {
      id: "first-share",
      group: "first",
      name: { en: "First challenge sent", vi: "Lần đầu thách đố" },
      icon: "share",
      goal: 1,
      count: (t) => t.shares,
    },
    ...tiers([10, 25, 50, 100, 250, 500, 1000], {
      id: "total",
      group: "total",
      name: { en: "{n} levels solved", vi: "Giải {n} màn" },
      icon: "trophy",
      count: (t) => t.solved,
    }),
    // Fixed goals, not the number of types: a new type takes no badge away.
    ...tiers([4, 8, 15, 30, 50], {
      id: "explorer",
      group: "total",
      name: { en: "{n} kinds of puzzle", vi: "Thử {n} loại trò chơi" },
      icon: "compass",
      count: (t) => t.types.size,
    }),
    ...tiers([10, 25, 50, 100, 200], {
      id: "doors",
      group: "total",
      name: { en: "{n} doors opened", vi: "Mở {n} cánh cửa" },
      icon: "door",
      count: (t) => t.doors,
    }),
    ...types.flatMap((type) =>
      tiers([1, 10, 25, 50, 100], {
        id: `type-${type}`,
        group: "type",
        type,
        name: { en: "{n} solved", vi: "Giải {n} màn" },
        icon: "badge",
        count: (t) => t.types.get(type) ?? 0,
      }),
    ),
    ...(["easy", "medium", "hard"] as const).flatMap((difficulty) =>
      tiers([10, 50, 100, 250], {
        id: difficulty,
        group: "difficulty",
        name: DIFFICULTY_NAMES[difficulty],
        icon: DIFFICULTY_ICONS[difficulty],
        count: (t) => t.difficulties.get(difficulty) ?? 0,
      }),
    ),
    ...tiers(STREAK_GOALS, {
      id: "streak",
      group: "streak",
      name: { en: "{n}-day streak", vi: "Chuỗi {n} ngày" },
      icon: "flame",
      count: (t) => t.streak,
    }),
    ...firstThen([7, 30, 100, 365], {
      id: "daily",
      group: "daily",
      name: { en: "Puzzle of the Day", vi: "Câu đố trong ngày" },
      icon: "calendar",
      count: (t) => t.daily.size,
    }),
    ...firstThen([7, 30, 100], {
      id: "trio",
      group: "daily",
      name: { en: "Daily trio", vi: "Bộ ba trong ngày" },
      icon: "trio",
      count: (t) => t.trio.size,
    }),
    ...firstThen([4, 12, 52], {
      id: "week",
      group: "daily",
      name: { en: "Puzzle of the Week", vi: "Câu đố trong tuần" },
      icon: "crown",
      count: (t) => t.week.size,
    }),
    ...firstThen([3, 6, 12], {
      id: "month",
      group: "daily",
      name: { en: "Puzzle of the Month", vi: "Câu đố trong tháng" },
      icon: "moon",
      count: (t) => t.month.size,
    }),
    ...firstThen([10, 50], {
      id: "speed",
      group: "speed",
      name: { en: "Half the time to spare", vi: "Còn hơn nửa thời gian" },
      icon: "clock",
      count: (t) => t.speedy,
    }),
    ...firstThen([10, 50, 100], {
      id: "quick",
      group: "speed",
      name: { en: "Under a minute", vi: "Dưới một phút" },
      icon: "comet",
      count: (t) => t.quick,
    }),
    ...tiers([5, 25, 100], {
      id: "timed",
      group: "speed",
      name: { en: "{n} timed levels", vi: "{n} màn tính giờ" },
      icon: "hourglass",
      count: (t) => t.timed,
    }),
    ...tiers([10, 50, 100, 250], {
      id: "no-hint",
      group: "skill",
      name: { en: "{n} without a hint", vi: "{n} màn không gợi ý" },
      icon: "brain",
      count: (t) => t.noHint,
    }),
    ...tiers([5, 25, 100], {
      id: "brave",
      group: "skill",
      name: { en: "{n} hard, no hints", vi: "{n} màn khó không gợi ý" },
      icon: "shield",
      count: (t) => t.brave,
    }),
    ...firstThen([4, 8, 15, 30, 50], {
      id: "ladder",
      group: "skill",
      name: { en: "Easy to hard in a type", vi: "Đủ ba độ khó một loại" },
      icon: "stairs",
      count: (t) => types.filter((type) => t.ladders.has(type)).length,
    }),
    ...tiers([3, 5, 10, 20], {
      id: "burst",
      group: "habit",
      name: { en: "{n} levels in a day", vi: "{n} màn trong một ngày" },
      icon: "rocket",
      count: (t) => t.burst,
    }),
    ...tiers([3, 5, 8], {
      id: "mixer",
      group: "habit",
      name: { en: "{n} types in a day", vi: "{n} loại trong một ngày" },
      icon: "pinwheel",
      count: (t) => t.mixer,
    }),
    ...tiers([7, 30, 100, 365], {
      id: "days",
      group: "habit",
      name: { en: "{n} days played", vi: "Chơi {n} ngày" },
      icon: "sun",
      count: (t) => t.days,
    }),
    ...firstThen([4, 12, 52], {
      id: "weekend",
      group: "habit",
      name: { en: "A full weekend", vi: "Trọn cuối tuần" },
      icon: "cup",
      count: (t) => t.weekends,
    }),
    ...firstThen([4, 12, 52], {
      id: "full-week",
      group: "habit",
      name: { en: "Every day of a week", vi: "Trọn một tuần" },
      icon: "target",
      count: (t) => t.fullWeeks,
    }),
    ...firstThen([10, 50], {
      id: "fresh",
      group: "habit",
      name: { en: "Solved while new", vi: "Giải khi màn vừa ra" },
      icon: "gift",
      count: (t) => t.fresh.size,
    }),
    ...tiers([50, 200, 500, 1000, 2500], {
      id: "stars",
      group: "collector",
      name: { en: "{n} stars earned", vi: "Kiếm {n} sao" },
      icon: "star",
      count: (t) => t.stars,
    }),
    ...tiers([5, 20, 50], {
      id: "shares",
      group: "collector",
      name: { en: "{n} challenges sent", vi: "Thách đố {n} lần" },
      icon: "share",
      count: (t) => t.shares,
    }),
    ...firstThen([3], {
      id: "themes",
      group: "collector",
      name: { en: "Board theme", vi: "Chủ đề bàn chơi" },
      icon: "palette",
      count: (t) => t.bought.get("theme") ?? 0,
    }),
    {
      id: "first-freeze",
      group: "collector",
      name: { en: "First streak freeze", vi: "Lần đầu giữ chuỗi" },
      icon: "snowflake",
      goal: 1,
      count: (t) => t.bought.get("freeze") ?? 0,
    },
    {
      id: "archive",
      group: "collector",
      name: { en: "Archive unlocked", vi: "Mở kho lưu trữ" },
      icon: "key",
      goal: 1,
      count: (t) => t.bought.get("archive") ?? 0,
    },
    ...tiers([5, 10, 20, 50], {
      id: "hearts",
      group: "collector",
      name: { en: "{n} favorites", vi: "{n} màn yêu thích" },
      icon: "heart",
      count: (t) => t.hearts,
    }),
  ];
}

/** Every badge with the player's count; the goals of one count share it. */
export function badgeCounts(
  state: PlayerState,
  types: readonly string[],
): { badge: Badge; count: number }[] {
  const { solves, daySolves, ledger, today } = state;
  const { tally, solve, play, pay } = tallyOf(state);
  for (const [id, first] of Object.entries(solves)) solve(id, first);
  for (const [day, ids] of Object.entries(daySolves)) {
    for (const id of ids) play(day, id);
  }
  for (const row of ledger) pay(row);
  // Every day of `daySolves`, also one without a level.
  const days = Object.keys(daySolves);
  tally.streak = streakOf(days, freezeDays(ledger), today).best;

  const counts = new Map<Badge["count"], number>();
  return badges(types).map((badge) => {
    const count = counts.get(badge.count) ?? badge.count(tally);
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
