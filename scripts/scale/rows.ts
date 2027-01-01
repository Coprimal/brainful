// What the site works out in one request or one step of a page, each as a
// function that can be timed anywhere: in node (`pnpm scale:bench`) and in a
// Worker. So nothing is imported here but src/core, and nothing is read: the
// caller makes the inputs. What src/core does not hold is copied, each copy with
// the name of its source; change them together.
import { addDays, utcDay } from "../../src/core/day.ts";
import {
  badgeCounts,
  earnedBadges,
  type PlayerState,
} from "../../src/core/economy/badges.ts";
import {
  type DaySolves,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";
import { byLatest } from "../../src/core/economy/latest.ts";
import type { LedgerEntry } from "../../src/core/economy/ledger.ts";
import { earnedOf, solveEntries } from "../../src/core/economy/solve.ts";
import type { Level, LevelEntry } from "../../src/core/level.ts";
import { isGenerated } from "../../src/core/level-id.ts";
import { registry } from "../../src/core/registry.ts";
import { monthOf, type Own, ownOf, siteOf } from "../../src/core/site.ts";
import { fitLevels } from "../../src/core/skill.ts";

// ---- the inputs --------------------------------------------------------------

/**
 * Today in every row. Always the same day, so that tables made on different days
 * compare; the inputs are made for it.
 */
export const DAY = "2026-12-31";

/** How many generated levels are published: 100 or 300 of each type. */
const sizeOf = (ofEach: number) =>
  String(ofEach * Object.keys(registry).length);
export const SIZES = [sizeOf(100), sizeOf(300)] as const;
export type Size = (typeof SIZES)[number];

type Entry = LevelEntry & Pick<Level, "effort">;

/** As `readGame` of src/worker/economy.ts selects them, and in its order. */
type LedgerRow = Omit<LedgerEntry, "levelId"> & {
  levelId: string | null;
  imported: number;
};
type DayRow = { day: string; levelId: string; imported: number };

export type Player = {
  solves: Readonly<Record<string, { at: number; ms: number; hinted: boolean }>>;
  daySolves: DaySolves;
  ledger: readonly LedgerEntry[];
  hearts: readonly string[];
  shares: number;
  /** The rows `ledger` and `daySolves` come from. */
  rows: { ledger: LedgerRow[]; days: DayRow[] };
};

/** All plain JSON. `inputName` says which of them there are for each size. */
export type Inputs = {
  /** Every published level, as the server and a browser hold them. */
  levels: readonly Entry[];
  /** The hand-made ones among them. */
  made: readonly Entry[];
  /**
   * Players with 30 and 365 played days, two solves on the last one. Their
   * levels are published at both sizes.
   */
  p30: Player;
  p365: Player;
  /**
   * The plays of each level, first those of the first size and then the others:
   * as many of the first ones as a size has levels are its own.
   */
  counts: readonly { id: string; starts: number; solves: number }[];
  /**
   * The table `level_lists`, a line for each row: type, rev, reserve and list,
   * with a space between them.
   */
  "lists.text": string;
  /** The body of `GET /api/levels`. */
  "all.text": string;
};
export type Need = keyof Inputs;

/** The name the input goes by: `levels-<size>`, `lists-<size>.text`, `p365`. */
export function inputName(need: Need, size: Size): string {
  if (need === "levels") return `levels-${size}`;
  if (need === "lists.text") return `lists-${size}.text`;
  return need === "all.text" ? `all-${size}.text` : need;
}

// ---- copies of the site's own code -------------------------------------------

type ListRow = { type: string; rev: number; list: string; reserve: number };

/** The loop over `all` in `build` of src/worker/catalogue.ts. */
function typesOf(all: readonly Entry[]): Map<string, Entry[]> {
  const types = new Map<string, Entry[]>();
  for (const entry of all) {
    const ofType = types.get(entry.type);
    if (ofType) ofType.push(entry);
    else types.set(entry.type, [entry]);
  }
  return types;
}

/** `build` of src/worker/catalogue.ts; `made` is its `handMadeEntries`. */
function build(
  version: number,
  made: readonly Entry[],
  rows: readonly ListRow[],
) {
  const all = [...made];
  const reserve = new Map<string, number>();
  for (const row of rows) {
    if (row.type === "") continue;
    for (const entry of JSON.parse(row.list) as Entry[]) all.push(entry);
    reserve.set(row.type, row.reserve);
  }
  const types = typesOf(all);
  return {
    version,
    all,
    byId: new Map(all.map((entry) => [entry.id, entry])),
    types,
    reserve,
  };
}

const held = new WeakMap<readonly Entry[], Map<string, Entry[]>>();

/**
 * `ofType` of the catalogue in src/worker/catalogue.ts. The server groups its
 * list by type when it reads it: here the first call for a list does.
 */
function ofType(levels: readonly Entry[], type: string): readonly Entry[] {
  let types = held.get(levels);
  if (!types) {
    types = typesOf(levels);
    held.set(levels, types);
  }
  return types.get(type) ?? [];
}

const heldById = new WeakMap<readonly Entry[], ReadonlyMap<string, Entry>>();

/** `byId` of the catalogue, which the server makes when it reads its list. */
function byId(levels: readonly Entry[]): ReadonlyMap<string, Entry> {
  let map = heldById.get(levels);
  if (!map) {
    map = new Map(levels.map((entry) => [entry.id, entry]));
    heldById.set(levels, map);
  }
  return map;
}

/** `listLevels` of src/worker/catalogue.ts, up to the text of its answer. */
const listText = (levels: readonly Entry[]) =>
  JSON.stringify({
    version: 1,
    levels: levels.filter((entry) => isGenerated(entry.id)),
  });

/** `LOW` of src/worker/release.ts. */
const LOW = 5;

/** `fewLeft` of src/worker/release.ts. */
function fewLeft(
  ofType: readonly LevelEntry[],
  levelId: string,
  ledger: readonly LedgerEntry[],
): boolean {
  const solved = new Set(
    ledger.flatMap((e) => (e.reason === "solve" && e.levelId) || []),
  ).add(levelId);
  const left = new Map<string, number>();
  for (const { id, difficulty } of ofType) {
    if (difficulty === "superhard") continue;
    left.set(
      difficulty,
      (left.get(difficulty) ?? 0) + (solved.has(id) ? 0 : 1),
    );
  }
  return [...left.values()].some((n) => n <= LOW);
}

/** `gameOf` of src/worker/economy.ts. */
export function gameOf(
  ledger: readonly LedgerRow[],
  days: readonly DayRow[],
): { ledger: LedgerEntry[]; daySolves: DaySolves } {
  const daySolves: Record<string, string[]> = {};
  for (const { day, levelId } of days) {
    daySolves[day] ??= [];
    daySolves[day].push(levelId);
  }
  return {
    ledger: ledger.map(({ levelId, imported: _, ...row }) =>
      levelId ? { ...row, levelId } : row,
    ),
    daySolves,
  };
}

/**
 * `submitAttempt` of src/worker/attempts.ts from `readGame` to its batch, then
 * `fewLeft` and `earnedOf`. None of the player's plays is imported, so `live`
 * there is the same game.
 */
function submit(
  all: readonly Entry[],
  level: Entry,
  at: number,
  { ledger, daySolves }: Player,
) {
  const hinted = ledger.some(
    (e) => e.reason === "hint" && e.levelId === level.id,
  );
  const ownsArchive = ledger.some((e) => e.id === "archive");
  const solve = { level, at, hinted, dailyDay: undefined };
  const solved = ledger.some((e) => e.id === `earn:${level.id}`);
  const state = { levels: all, solved, ledger, daySolves };
  const rows = solveEntries(solve, state);
  const own = new Set(solveEntries(solve, state).map((e) => e.id));
  const earns = rows.map((row) => ({
    ...row,
    imported: own.has(row.id) ? 0 : 1,
  }));
  const isDaily = puzzleOfDay(all, utcDay(at))?.id === level.id;
  const few = fewLeft(ofType(all, level.type), level.id, ledger);
  return { earns, earned: earnedOf(rows, hinted), ownsArchive, isDaily, few };
}

/** `refit` of src/worker/difficulty.ts, between its read and its batch. */
function refit(all: readonly Entry[], totals: Inputs["counts"]): string[] {
  const found = fitLevels(all, totals);
  const types = new Map<string, { id: string; d: number; n: number }[]>();
  for (const { id, type } of all) {
    const { d, n } = found.get(id) ?? { d: 0, n: 0 };
    const ofType = types.get(type) ?? [];
    ofType.push({ id, d: Math.round(d * 1000) / 1000, n });
    types.set(type, ofType);
  }
  return [...types].map(([, fit]) => JSON.stringify(fit));
}

/** `ownFor` of src/client/level/site.ts, answered as src/worker/site.ts does. */
function ownFor(
  levels: readonly Entry[],
  { solves, daySolves, hearts }: Player,
): Own {
  const ids = new Set([
    ...Object.keys(solves),
    ...Object.values(daySolves).flat(),
    ...hearts,
  ]);
  const days = Object.keys(daySolves);
  return ownOf(byId(levels), levels, [...ids], days, DAY);
}

const heldOwn = new WeakMap<readonly Entry[], WeakMap<Player, Own>>();

/**
 * What a page holds of the player's own levels (`useOwn` of
 * src/client/level/useSite.ts). It gets them by a request: here the first call
 * for a list and a player makes them, and is no work of the page.
 */
function ownHeld(levels: readonly Entry[], player: Player): Own {
  const players = heldOwn.get(levels) ?? new WeakMap<Player, Own>();
  heldOwn.set(levels, players);
  const own = players.get(player) ?? ownFor(levels, player);
  players.set(player, own);
  return own;
}

/**
 * `compare` of `watchBadges` in src/client/badges/unlock.ts, once it has the own
 * levels of both games.
 */
function unlocked(from: PlayerState, to: PlayerState): string[] {
  const has = (state: PlayerState) =>
    badgeCounts(state, TYPES).filter((b) => b.count >= b.badge.goal);
  const old = new Set(has(from).map(({ badge }) => badge.id));
  return has(to)
    .map(({ badge }) => badge.id)
    .filter((id) => !old.has(id));
}

// ---- the rows ----------------------------------------------------------------

const TYPES = Object.keys(registry);

/** The player as the badges take them. */
const stateOf = (
  { solves, daySolves, ledger, hearts, shares }: Player,
  levels: readonly LevelEntry[],
) => ({ solves, daySolves, ledger, hearts, shares, levels, today: DAY });

/** The same on a page, which has only the player's own levels and picks. */
const pageStateOf = (player: Player, { levels, picks }: Own) => ({
  ...stateOf(player, levels),
  picks,
});

/** The ids of the day's, the trio's, the week's and the month's picks. */
const picksOf = (levels: readonly Entry[], day: string) =>
  [
    puzzleOfDay(levels, day),
    ...trio(levels, day),
    puzzleOfWeek(levels, day),
    puzzleOfMonth(levels, day),
  ].flatMap((l) => l?.id ?? []);

/** FNV-1a over the characters: a long text in 8 hex digits. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

const hashOf = (ids: readonly string[]) => hash(ids.join(" "));

/** Tells two results apart, on any machine. */
export type Digest = Readonly<Record<string, string | number | boolean>>;

export type Row = {
  needs: readonly Need[];
  run(inputs: Inputs): Digest;
};

/** A row that can only use the inputs it asks for. */
const row = <N extends Need>(
  needs: readonly N[],
  run: (inputs: Pick<Inputs, N>) => Digest,
): Row => ({ needs, run });

export const rows: Readonly<Record<string, Row>> = {
  // `readLists` of src/worker/catalogue.ts, after its query.
  "cold.all": row(["made", "lists.text"], (inputs) => {
    const results = inputs["lists.text"].split("\n").map((line): ListRow => {
      const [type, rev, reserve] = line.split(" ", 3);
      const list = line.slice(type.length + rev.length + reserve.length + 3);
      return { type, rev: Number(rev), list, reserve: Number(reserve) };
    });
    const version = results.find((r) => r.type === "")?.rev;
    if (version === undefined) throw new Error("level_lists has no version");
    const { byId, types, reserve } = build(version, inputs.made, results);
    return { levels: byId.size, types: types.size, lists: reserve.size };
  }),

  "picks.day": row(["levels"], ({ levels }) => ({
    picks: picksOf(levels, DAY).join(" "),
  })),

  "picks.365": row(["levels"], ({ levels }) => {
    const picks = Array.from({ length: 365 }, (_, i) =>
      picksOf(levels, addDays(DAY, -i)),
    ).flat();
    return {
      picks: picks.length,
      levels: new Set(picks).size,
      ids: hashOf(picks),
    };
  }),

  // The third solve of the day, which looks up the trio too: a hand-made level,
  // for they come first.
  "submit.core": row(["levels", "p365"], ({ levels, p365 }) => {
    const level = levels.find((l) => !Object.hasOwn(p365.solves, l.id));
    if (!level) throw new Error("no level is left to solve");
    const at = Date.parse(`${DAY}T12:00:00Z`);
    const { earns, earned, isDaily, few } = submit(levels, level, at, p365);
    return {
      level: level.id,
      rows: earns.length,
      ids: hashOf(earns.map((e) => e.id)),
      ...earned,
      isDaily,
      few,
    };
  }),

  // `statsOf` of src/worker/players.ts has the same call.
  "badges.30": row(["levels", "p30"], ({ levels, p30 }) => {
    const ids = earnedBadges(stateOf(p30, levels), TYPES);
    return { badges: ids.length, ids: hashOf(ids) };
  }),
  "badges.365": row(["levels", "p365"], ({ levels, p365 }) => {
    const ids = earnedBadges(stateOf(p365, levels), TYPES);
    return { badges: ids.length, ids: hashOf(ids) };
  }),

  // The player has just sent a challenge: any change of the game costs as much.
  "badges.watch": row(["levels", "p365"], ({ levels, p365 }) => {
    const from = pageStateOf(p365, ownHeld(levels, p365));
    return {
      unlocked: unlocked(from, { ...from, shares: from.shares + 1 }).join(" "),
    };
  }),

  // The dialog with all badges (src/client/badges/Badges.tsx), and the counts
  // that say which are earned.
  "badges.latest": row(["levels", "p365"], ({ levels, p365 }) => {
    const state = pageStateOf(p365, ownHeld(levels, p365));
    const earned = badgeCounts(state, TYPES)
      .filter(({ badge, count }) => count >= badge.goal)
      .map(({ badge }) => badge);
    const dated = byLatest(state, earned);
    return {
      badges: dated.length,
      latest: dated[0]?.badge.id ?? "",
      order: hashOf(dated.map(({ badge, at }) => `${badge.id}@${at ?? ""}`)),
    };
  }),

  "refit.all": row(["levels", "counts"], ({ levels, counts }) => {
    const fits = refit(levels, counts.slice(0, levels.length));
    return { types: fits.length, chars: fits.join("").length };
  }),

  "list.all": row(["levels"], ({ levels }) => ({
    chars: listText(levels).length,
  })),
  "list.type": row(["levels"], ({ levels }) => ({
    chars: listText(ofType(levels, levels[levels.length - 1].type)).length,
  })),

  // `ask` of src/client/level/data.ts for all types, up to the text of its copy:
  // there is no localStorage here to write it to. All texts are ASCII.
  "client.parse": row(["all.text"], (inputs) => {
    const text = inputs["all.text"];
    const { version, levels } = JSON.parse(text) as {
      version: number;
      levels: LevelEntry[];
    };
    const copy = JSON.stringify({ day: DAY, version, levels });
    return { bytes: text.length, levels: levels.length, copy: copy.length };
  }),

  // The answers of src/worker/site.ts: `GET /api/site`, `GET /api/picks` and
  // `POST /api/own`.
  "site.day": row(["levels"], ({ levels }) => {
    const { counts, picks } = siteOf(levels, DAY);
    const all = Object.values(counts).flatMap((ofType) =>
      Object.values(ofType),
    );
    const { daily, trio, week, month } = picks;
    const ids = [daily, ...trio, week, month].flatMap((l) => l?.id ?? []);
    return { levels: all.reduce((sum, n) => sum + n, 0), picks: hashOf(ids) };
  }),
  "picks.month": row(["levels"], ({ levels }) => {
    const { days } = monthOf(levels, DAY.slice(0, 7), DAY);
    return { days: days.length, ids: hashOf(days.map((d) => d.level.id)) };
  }),
  "own.365": row(["levels", "p365"], ({ levels, p365 }) => {
    const own = ownFor(levels, p365);
    const picks = Object.values(own.picks).flatMap(
      ({ daily, trio, week, month }) =>
        [daily, ...trio, week, month].flatMap((id) => id ?? []),
    );
    return { levels: own.levels.length, picks: hashOf(picks) };
  }),

  // `readGame` of src/worker/economy.ts, after its queries.
  "ledger.read": row(["p365"], ({ p365 }) => {
    const { ledger, days } = p365.rows;
    const game = gameOf(ledger, days);
    const live = gameOf(
      ledger.filter((r) => !r.imported),
      days.filter((r) => !r.imported),
    );
    return {
      ledger: game.ledger.length,
      days: Object.keys(game.daySolves).length,
      live: live.ledger.length,
    };
  }),
};

/** Plain arithmetic in a loop, to tell how fast a machine is. */
export function spin(n: number): number {
  let x = 1;
  for (let i = 0; i < n; i++) x = (Math.imul(x, 1_103_515_245) + 12_345) | 0;
  return x;
}
