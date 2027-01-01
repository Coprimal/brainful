import { addDays, isDay, monthStart, utcDay } from "../../core/day.ts";
import { doorNo } from "../../core/doors.ts";
import type { DayPicks } from "../../core/economy/daily.ts";
import type { LevelEntry } from "../../core/level.ts";
import { LEVEL_ID } from "../../core/level-id.ts";
import {
  type MonthPicks,
  monthOf,
  type Own,
  ownOf,
  type Site,
  siteOf,
} from "../../core/site.ts";
import { api } from "../api.ts";
import {
  parseJson,
  readText,
  removeText,
  storeKey,
  writeText,
} from "../store/storage.ts";
import { allFiles, staleness } from "./data.ts";
import { GENERATED } from "./generated.ts";

// What a page shows of all levels, without their list: the counts and the
// picks, a month of past puzzles, a player's own levels. From the server, or
// worked out from the hand-made files where the site asks for no other level.
// Never import the game's store here: it will import this file.

// ---- the shape of an answer, and of a stored copy ---------------------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isListOf = <T>(v: unknown, is: (item: unknown) => item is T): v is T[] =>
  Array.isArray(v) && v.every(is);

const isEntry = (v: unknown): v is LevelEntry =>
  isObject(v) && isText(v.id) && isText(v.type) && isText(v.difficulty);

/** A day's four picks, each of them an entry or an id. */
const isPicks = <T>(v: unknown, is: (item: unknown) => item is T): boolean =>
  isObject(v) &&
  [v.daily, v.week, v.month].every((pick) => pick === null || is(pick)) &&
  isListOf(v.trio, is);

const isSite = (v: unknown, day: string): v is Site =>
  isObject(v) &&
  v.day === day &&
  isObject(v.counts) &&
  Object.values(v.counts).every(isObject) &&
  isObject(v.fresh) &&
  isPicks(v.picks, isEntry);

const isMonth = (v: unknown): v is MonthPicks =>
  isObject(v) &&
  isText(v.month) &&
  isText(v.first) &&
  Array.isArray(v.days) &&
  v.days.every((d) => isObject(d) && isText(d.day) && isEntry(d.level));

const isOwn = (v: unknown): v is Own =>
  isObject(v) &&
  isListOf(v.levels, isEntry) &&
  isObject(v.picks) &&
  Object.values(v.picks).every((picks) => isPicks(picks, isText));

// ---- the counts and the picks of a day --------------------------------------

/** The latest answer. `at`: when it was asked for, not when it came. */
let kept: { site: Site; at: number } | undefined;
const requests = new Map<string, Promise<Site>>();

/** The latest answer, which names its day: for when the server fails. */
const SITE_KEY = storeKey("site");

function siteCopy(day: string): Site | undefined {
  const copy = parseJson(readText(SITE_KEY));
  return isSite(copy, day) ? copy : undefined;
}

/** Whether what is kept is of a later day: an answer came after midnight. */
const isLate = (day: string) => kept !== undefined && kept.site.day > day;

/** Fills `kept`; without an answer, with what there is of that day. */
async function askSite(day: string): Promise<Site> {
  const at = Date.now();
  try {
    const answer = await api("GET", `/api/site?day=${day}`);
    if (!isSite(answer, day)) throw new Error("/api/site: not that day's site");
    if (!isLate(day)) {
      kept = { site: answer, at };
      writeText(SITE_KEY, JSON.stringify(answer));
    }
    return answer;
  } catch (e) {
    const old = kept?.site.day === day ? kept.site : siteCopy(day);
    if (!old) throw e;
    // As if new: a server that fails is not asked again on every page.
    if (!isLate(day)) kept = { site: old, at: Date.now() };
    return old;
  }
}

/**
 * The counts and the picks of `day`. An answer of today that is only old is
 * handed out at once and asked for again behind it, unless `renew`.
 */
export async function site(day: string, renew = false): Promise<Site> {
  if (!GENERATED) return siteOf(await allFiles(), day);
  const held = kept?.site.day === day ? kept : undefined;
  const age = held && staleness(held.at, Date.now());
  if (held && !age) return held.site;
  let request = requests.get(day);
  if (!request) {
    request = askSite(day).finally(() => requests.delete(day));
    requests.set(day, request);
  }
  if (held && age === "age" && !renew) {
    request.catch(() => {}); // nobody waits for it
    return held.site;
  }
  return request;
}

// ---- a month of past puzzles ------------------------------------------------

/** By month, with the UTC day it was asked on: a month grows at midnight. */
const months = new Map<string, { day: string; picks: MonthPicks }>();

/**
 * Whether an answer has all that the month asked for lists on `day`. Not from a
 * server that is still in the day before: this device's clock is a little ahead.
 */
export function isWhole(
  { month, first, days }: MonthPicks,
  asked: string | undefined,
  day: string,
): boolean {
  // One that cannot be shown is answered with the current month.
  if (month !== asked && month !== day.slice(0, 7)) return false;
  const start = `${month}-01`;
  const end = addDays(monthStart(addDays(start, 31)), -1);
  const [last] = [end, addDays(day, -1)].sort();
  if (last < start || last < first) return true; // nothing to list yet
  return (days.at(-1)?.day ?? "") >= last;
}

/**
 * The past Puzzles of the Day of `month` ("YYYY-MM"); of the current one
 * without it, or when it cannot be shown.
 */
export async function month(month: string | undefined): Promise<MonthPicks> {
  const day = utcDay(Date.now());
  if (!GENERATED) return monthOf(await allFiles(), month, day);
  const asked = month ?? day.slice(0, 7);
  const held = months.get(asked);
  if (held?.day === day) return held.picks;
  // The day is for the browser's own cache: no answer of yesterday's from it.
  const query =
    month === undefined ? "" : `&month=${encodeURIComponent(month)}`;
  const picks = await api("GET", `/api/picks?day=${day}${query}`);
  if (!isMonth(picks)) throw new Error("/api/picks: not a month");
  if (isWhole(picks, month, day)) {
    months.set(asked, { day, picks });
    months.set(picks.month, { day, picks });
  }
  return picks;
}

// ---- a player's own levels --------------------------------------------------

/** What is known on a UTC day of the levels and days asked for. */
type Held = {
  day: string;
  /** Null: no such level. */
  levels: Map<string, LevelEntry | null>;
  picks: Map<string, DayPicks>;
  /** The ids and the days on their way. */
  asking: Map<string, Promise<void>>;
};
let held: Held | undefined;

const OWN_KEY = storeKey("own");
/** Whose levels these are, as the store says: a player's id, null: a guest. */
let owner: string | null = null;

/** What is held of `day`, at first from the copy when that is of `day`. */
function heldOn(day: string): Held {
  if (held?.day === day) return held;
  held = { day, levels: new Map(), picks: new Map(), asking: new Map() };
  const copy = parseJson(readText(OWN_KEY));
  if (isObject(copy) && copy.owner !== owner) {
    removeText(OWN_KEY);
  } else if (isObject(copy) && copy.day === day && isOwn(copy)) {
    const { none } = copy as { none?: unknown };
    if (isListOf(none, isText))
      for (const id of none) held.levels.set(id, null);
    for (const level of copy.levels) held.levels.set(level.id, level);
    held.picks = new Map(Object.entries(copy.picks));
  }
  return held;
}

function saveOwn({ day, levels, picks }: Held): void {
  const entries = [...levels];
  writeText(
    OWN_KEY,
    JSON.stringify({
      owner,
      day,
      levels: entries.flatMap(([, level]) => level ?? []),
      none: entries.flatMap(([id, level]) => (level ? [] : id)),
      picks: Object.fromEntries(picks),
    }),
  );
}

/** The picks of `day` from the site's answer, when there is one. */
function picksOfSite(day: string): DayPicks | undefined {
  const answer =
    kept?.site.day === day
      ? kept.site
      : day === utcDay(Date.now())
        ? siteCopy(day)
        : undefined;
  if (!answer) return undefined;
  const { daily, trio, week, month } = answer.picks;
  return {
    daily: daily?.id ?? null,
    trio: trio.map((level) => level.id),
    week: week?.id ?? null,
    month: month?.id ?? null,
  };
}

/** The body of one `POST /api/own`. */
type Part = { ids: string[]; days: string[] };
/** A little under what the server takes: 5,000 ids, 400 days and 128 kB. */
const MAX_PART = { ids: 5_000, days: 400, text: 120_000 };

function partsOf(ids: readonly string[], days: readonly string[]): Part[] {
  const parts: Part[] = [];
  let length = 0; // of the last part as JSON
  const add = (list: keyof Part, text: string) => {
    let part = parts.at(-1);
    const more = text.length + 3; // its quotes and comma
    if (
      !part ||
      part[list].length === MAX_PART[list] ||
      length + more > MAX_PART.text
    ) {
      part = { ids: [], days: [] };
      parts.push(part);
      length = JSON.stringify(part).length;
    }
    part[list].push(text);
    length += more;
  };
  for (const id of ids) add("ids", id);
  for (const day of days) add("days", day);
  return parts;
}

/** Fills `into`, which may be of a day or a player that is over by then. */
async function askOwn(into: Held, part: Part): Promise<void> {
  try {
    const answer = await api("POST", "/api/own", part);
    if (!isOwn(answer)) throw new Error("/api/own: not a player's levels");
    const found = new Map(answer.levels.map((level) => [level.id, level]));
    for (const id of part.ids) into.levels.set(id, found.get(id) ?? null);
    for (const day of part.days) {
      if (Object.hasOwn(answer.picks, day)) {
        into.picks.set(day, answer.picks[day]);
      }
    }
    if (into === held) saveOwn(into);
  } finally {
    for (const key of [...part.ids, ...part.days]) into.asking.delete(key);
  }
}

/** From what is held; only what is missing is asked for. */
async function heldOwn(
  asked: readonly string[],
  askedDays: readonly string[],
): Promise<Own> {
  const from = heldOn(utcDay(Date.now()));
  // No server knows the others, and one of them would spoil the whole request.
  const ids = [...new Set(asked)].filter(
    (id) => LEVEL_ID.test(id) && doorNo(id) === null,
  );
  const days = [...new Set(askedDays)].filter(isDay);
  for (const day of days) {
    const picks = from.picks.has(day) ? undefined : picksOfSite(day);
    if (picks) from.picks.set(day, picks);
  }
  const newIds = ids.filter((id) => !from.levels.has(id));
  const newDays = days.filter((day) => !from.picks.has(day));
  // No id looks like a day, so one map holds both.
  const notAsked = (key: string) => !from.asking.has(key);
  for (const part of partsOf(
    newIds.filter(notAsked),
    newDays.filter(notAsked),
  )) {
    const request = askOwn(from, part);
    for (const key of [...part.ids, ...part.days]) {
      from.asking.set(key, request);
    }
  }
  await Promise.all(
    new Set([...newIds, ...newDays].map((key) => from.asking.get(key))),
  );
  return {
    levels: ids.flatMap((id) => from.levels.get(id) ?? []),
    picks: Object.fromEntries(
      days.flatMap((day) => {
        const picks = from.picks.get(day);
        return picks ? [[day, picks]] : [];
      }),
    ),
  };
}

async function fileOwn(
  ids: readonly string[],
  days: readonly string[],
): Promise<Own> {
  const files = await allFiles();
  const byId = new Map(files.map((level) => [level.id, level]));
  return ownOf(byId, files, ids, days, utcDay(Date.now()));
}

/** The ids and days each answer was asked for, whatever came back. */
let askedFor = new WeakMap<
  Own,
  { ids: ReadonlySet<string>; days: ReadonlySet<string> }
>();

/** The published levels among `ids`, and the picks of each of `days`. */
export async function own(
  ids: readonly string[],
  days: readonly string[],
): Promise<Own> {
  const into = askedFor; // before the wait: `forgetOwn` begins a new one
  let answer: Own = { levels: [], picks: {} };
  if (ids.length + days.length > 0) {
    answer = await (GENERATED ? heldOwn : fileOwn)(ids, days);
  }
  into.set(answer, { ids: new Set(ids), days: new Set(days) });
  return answer;
}

/**
 * Nothing of a player's own levels stays, and no answer from before is handed
 * out again (`heldFor`): for when the player changes.
 */
export function forgetOwn(): void {
  held = undefined;
  askedFor = new WeakMap();
  removeText(OWN_KEY);
}

/**
 * Whose levels are asked for from now on. A copy of another player's goes at
 * once: one stays behind when the account's own copy could not be stored.
 */
export function setOwner(id: string | null): void {
  owner = id;
  heldOn(utcDay(Date.now()));
}

// ---- for a game -------------------------------------------------------------

/** The part of the game's state that names levels and days. */
export type Game = {
  solves: Record<string, unknown>;
  daySolves: Readonly<Record<string, readonly string[]>>;
  hearts: readonly string[];
};

const idsOf = ({ solves, daySolves, hearts }: Game): string[] => [
  ...new Set([
    ...Object.keys(solves),
    ...Object.values(daySolves).flat(),
    ...hearts,
  ]),
];
const daysOf = (game: Game): string[] => Object.keys(game.daySolves);

/** `own` for every level and day of a game. */
export const ownFor = (game: Game): Promise<Own> =>
  own(idsOf(game), daysOf(game));

/** Whether `own` was asked for every level and day of `game`. */
export function covers(own: Own, game: Game): boolean {
  const asked = askedFor.get(own);
  return (
    asked !== undefined &&
    idsOf(game).every((id) => asked.ids.has(id)) &&
    daysOf(game).every((day) => asked.days.has(day))
  );
}

/** Whether `game` is `before` with a solve or a heart more. */
function oneStepMore(before: Game, game: Game): boolean {
  const grown = (old: string[], now: string[], most: number) => {
    const all = new Set(now);
    return old.every((x) => all.has(x)) && now.length - old.length <= most;
  };
  return (
    // Not from an empty game: a signed-in player has one until the server
    // answers, and what it holds is not theirs.
    idsOf(before).length + daysOf(before).length > 0 &&
    grown(idsOf(before), idsOf(game), 3) &&
    grown(daysOf(before), daysOf(game), 1)
  );
}

type Answer = { own: Own; game: Game };

/**
 * What may be shown as the own levels of `game`: the newest answer when it
 * covers the game, or the one before while that of one step more is on its way.
 */
export function heldFor(
  before: Answer | undefined,
  answer: Answer | undefined,
  game: Game,
): Own | undefined {
  if (answer && covers(answer.own, game)) return answer.own;
  return before &&
    askedFor.has(before.own) && // not from before `forgetOwn`
    oneStepMore(before.game, game)
    ? before.own
    : undefined;
}
