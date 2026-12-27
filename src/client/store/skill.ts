import { useEffect, useState } from "preact/hooks";
import type { Difficulty, LevelEntry } from "../../core/level.ts";
import { said as answered, pick, played, START } from "../../core/skill.ts";
import type { Answer } from "../../core/vote.ts";
import { api } from "../api.ts";
import { parseJson, readText, storeKey, writeText } from "./storage.ts";

// The player's skill per type, which picks the next level. Kept in this
// browser only, for guests and accounts alike, and never sent.

const KEY = storeKey("skill");

type TypeSkill = {
  readonly skill: number;
  /** Wins and losses counted so far. */
  readonly plays: number;
  /** The levels left unsolved: a loss counts once. */
  readonly lost: readonly string[];
  /** Tried and not solved yet: a loss once another level is tried. */
  readonly open?: string;
};
/** By type. A Map, since a stored type can have any name ("toString"). */
type Skills = ReadonlyMap<string, TypeSkill>;

/** The game's solves by level ID; only the IDs count. */
type Solves = Readonly<Record<string, unknown>>;

const NEW: TypeSkill = { skill: START, plays: 0, lost: [] };

const isNumber = (x: unknown): x is number => Number.isFinite(x);
const isText = (x: unknown): x is string => typeof x === "string";

/** A type that cannot be read counts as new. */
function parseSkills(text: string | null | undefined): Skills {
  const raw = parseJson(text) as
    | Record<string, Record<string, unknown> | null>
    | null
    | undefined;
  const found = new Map<string, TypeSkill>();
  for (const [type, kept] of Object.entries(raw ?? {})) {
    const { skill, plays, lost, open } = kept ?? {};
    if (!isNumber(skill) || !isNumber(plays) || plays < 0) continue;
    found.set(type, {
      skill,
      plays,
      lost: Array.isArray(lost) ? lost.filter(isText) : [],
      open: isText(open) ? open : undefined,
    });
  }
  return found;
}

let current = parseSkills(readText(KEY));
/** Storage is blocked or full: what this page knows is all there is. */
let unsaved = false;
const listeners = new Set<(skills: Skills) => void>();

function show(next: Skills) {
  current = next;
  for (const listener of listeners) listener(next);
}

const read = () => (unsaved ? current : parseSkills(readText(KEY)));

/** Reads again first: another tab may have written. */
function update(type: string, change: (kept: TypeSkill) => TypeSkill): void {
  const skills = read();
  const kept = skills.get(type) ?? NEW;
  const next = change(kept);
  if (next === kept) return;
  const all = new Map(skills).set(type, next);
  unsaved = !writeText(KEY, JSON.stringify(Object.fromEntries(all)));
  show(all);
}

// Another tab of this browser changed it.
addEventListener("storage", (e) => {
  if (e.key === KEY || e.key === null) show(read());
});
// Back to a page the browser had frozen: it has missed those.
addEventListener("pageshow", (e) => {
  if (e.persisted) show(read());
});

/** Every type's skill; re-renders also when a fit arrives. */
export function useSkill(): Skills {
  const [value, setValue] = useState(current);
  useEffect(() => {
    listeners.add(setValue);
    setValue(current);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

/** How hard a level is, and how many starts tell so. */
type Fitted = { d: number; n: number };

/** What the server knows, by type; empty until it answers. */
const fits = new Map<string, ReadonlyMap<string, Fitted>>();
/** The lists of the types opened so far, for their guesses. */
const lists = new Map<string, readonly LevelEntry[]>();
/** The wins counted on this page: a solve that was not saved can come again. */
const counted = new Set<string>();

/** Once per visit; without an answer the guesses serve. */
async function fetchFit(type: string): Promise<void> {
  if (fits.has(type)) return;
  fits.set(type, new Map());
  try {
    const answer = (await api(
      "GET",
      `/api/difficulty?type=${encodeURIComponent(type)}`,
    )) as { levels: ({ id: string } & Fitted)[] };
    fits.set(
      type,
      new Map(
        answer.levels
          .filter(({ d, n }) => isNumber(d) && isNumber(n) && n >= 0)
          .map(({ id, d, n }) => [id, { d, n }]),
      ),
    );
    show(new Map(current)); // a new object, or no component would render
  } catch {
    // Offline or an odd answer: only a less exact pick.
  }
}

const fitted = (
  type: string,
  { id, guess = 0 }: Pick<LevelEntry, "id" | "guess">,
): Fitted => fits.get(type)?.get(id) ?? { d: guess, n: 0 };

const hardness = (
  type: string,
  id: string,
  entries: readonly LevelEntry[] = lists.get(type) ?? [],
): number => fitted(type, entries.find((l) => l.id === id) ?? { id }).d;

const count = (kept: TypeSkill, d: number, solved: boolean): TypeSkill => ({
  ...kept,
  skill: played(kept.skill, kept.plays, d, solved),
  plays: kept.plays + 1,
});

const lose = (kept: TypeSkill, id: string, d: number): TypeSkill =>
  kept.lost.includes(id)
    ? kept
    : { ...count(kept, d, false), lost: [...kept.lost, id] };

/**
 * A page shows a type: call it with the type's list, and again when the solves
 * change (an account's can come late). Where no play is known yet, the solved
 * levels count as wins: the player has played on another device, or this
 * browser's data was cleared.
 */
export function openType(
  type: string,
  entries: readonly LevelEntry[],
  solves: Solves,
): void {
  lists.set(type, entries);
  void fetchFit(type);
  const solved = entries.filter((l) => Object.hasOwn(solves, l.id));
  if (solved.length === 0) return;
  update(type, (kept) => {
    if (kept.plays > 0) return kept;
    for (const { id } of solved) counted.add(id);
    return solved
      .map((l) => fitted(type, l).d)
      .sort((a, b) => a - b)
      .reduce((skill, d) => count(skill, d, true), kept);
  });
}

/**
 * The first move on a level: another one left open is lost now. One solved
 * before is only played again, so it is never open.
 */
export function tried(type: string, id: string, solves: Solves): void {
  update(type, (kept) => {
    const { open } = kept;
    const now = Object.hasOwn(solves, id) ? undefined : id;
    if (open === now) return kept;
    const left =
      open === undefined || open === id || Object.hasOwn(solves, open)
        ? kept
        : lose(kept, open, hardness(type, open));
    return { ...left, open: now };
  });
}

/**
 * A level is solved that the game does not hold as solved. Not after the save:
 * Next changes at once, and a move on the next level finds nothing left open.
 */
export function won(type: string, id: string): void {
  update(type, (kept) => {
    const next = counted.has(id) ? kept : count(kept, hardness(type, id), true);
    counted.add(id);
    return {
      ...next,
      lost: next.lost.filter((l) => l !== id),
      open: next.open === id ? undefined : next.open,
    };
  });
}

/** Too hard, says the player: lost at once, also before the first move. */
export function gaveUp(type: string, id: string, solves: Solves): void {
  if (Object.hasOwn(solves, id)) return;
  update(type, (kept) => {
    const next = lose(kept, id, hardness(type, id));
    return next.open === id ? { ...next, open: undefined } : next;
  });
}

/** The answer after a solve. */
export function said(type: string, answer: Answer): void {
  update(type, (kept) => ({ ...kept, skill: answered(kept.skill, answer) }));
}

/** What can be offered; a lost level only when no other is left. */
function candidates(
  type: string,
  entries: readonly LevelEntry[],
  solves: Solves,
  shown: readonly Difficulty[],
  lost: readonly string[],
  playing: string | undefined,
) {
  const left = entries.filter(
    (l) =>
      shown.includes(l.difficulty) &&
      l.id !== playing &&
      !Object.hasOwn(solves, l.id),
  );
  const fresh = left.filter((l) => !lost.includes(l.id));
  return (fresh.length > 0 ? fresh : left).map((l) => ({
    ...l,
    ...fitted(type, l),
  }));
}

/** The ID of the level to play next, never `playing`; `shown`: the bands. */
export function next(
  type: string,
  entries: readonly LevelEntry[],
  solves: Solves,
  shown: readonly Difficulty[],
  playing?: string,
): string | undefined {
  const { skill, plays, lost } = current.get(type) ?? NEW;
  return pick(
    candidates(type, entries, solves, shown, lost, playing),
    skill,
    plays,
  )?.id;
}

/**
 * The ID of an easier level than `playing`: the one `gaveUp` leads to, picked
 * with the skill as it will be then, so the link is right before the click.
 */
export function easier(
  type: string,
  entries: readonly LevelEntry[],
  solves: Solves,
  shown: readonly Difficulty[],
  playing: string,
): string | undefined {
  const d = hardness(type, playing, entries);
  const kept = current.get(type) ?? NEW;
  // As in `gaveUp`: one solved before is never lost.
  const { skill, plays, lost } = Object.hasOwn(solves, playing)
    ? kept
    : lose(kept, playing, d);
  return pick(
    candidates(type, entries, solves, shown, lost, playing).filter(
      (l) => l.d < d,
    ),
    skill,
    plays,
  )?.id;
}
