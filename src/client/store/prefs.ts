import { useEffect, useState } from "preact/hooks";
import type { Difficulty } from "../../core/level.ts";
import { parseJson, readText, storeKey, writeText } from "./storage.ts";

// The player's preferences: kept in this browser only, for guests too. Loads
// without a DOM (the guides' tests); `startPrefs` ties it to the page.

const KEY = storeKey("prefs");

const SWITCHES = [
  "hideTimer",
  "lessMotion",
  "noVibration",
  "hideStats",
  "quickHint",
  "only3d",
  "hideWays",
  "hideAir",
  "superhard",
] as const;
export type Switch = (typeof SWITCHES)[number];
/** Easy to hard; the ones shown are always in this order. */
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Prefs = Readonly<Record<Switch, boolean>> & {
  /** The ones shown, of the three; never empty. */
  readonly difficulties: readonly Difficulty[];
};

/**
 * Whatever cannot be read is off, but super hard, which is on unless turned off;
 * without a known difficulty all are shown.
 */
export function parsePrefs(text: string | null | undefined): Prefs {
  const raw = parseJson(text) as Record<string, unknown> | null | undefined;
  const kept = raw?.difficulties;
  const shown = DIFFICULTIES.filter(
    (d) => Array.isArray(kept) && kept.includes(d),
  );
  return {
    ...(Object.fromEntries(
      SWITCHES.map((name) => [
        name,
        name === "superhard" ? raw?.[name] !== false : raw?.[name] === true,
      ]),
    ) as Record<Switch, boolean>),
    difficulties: shown.length > 0 ? shown : DIFFICULTIES,
  };
}

let current = parsePrefs(readText(KEY));
const listeners = new Set<(prefs: Prefs) => void>();

function show(next: Prefs) {
  current = next;
  // What scripts/less-motion.ts writes its rules for.
  const { dataset } = document.documentElement;
  if (next.lessMotion) dataset.motion = "less";
  else delete dataset.motion;
  for (const listener of listeners) listener(next);
}

/** Once, before the first render. */
export function startPrefs(): void {
  show(current);
  const reload = () => show(parsePrefs(readText(KEY)));
  // Another tab of this browser changed them.
  addEventListener("storage", (e) => {
    if (e.key === KEY || e.key === null) reload();
  });
  // Back to a page the browser had frozen: it has missed those.
  addEventListener("pageshow", (e) => {
    if (e.persisted) reload();
  });
}

/** Shows at once; where storage is blocked, for this page only. */
export function setPrefs(change: Partial<Prefs>): void {
  show({ ...current, ...change });
  writeText(KEY, JSON.stringify(current));
}

/**
 * What lists, random levels and "Next level" offer: the difficulties shown, and
 * super hard unless the player turned it off. Can be a new array at each call,
 * so no memo may depend on it.
 */
export const offered = ({
  difficulties,
  superhard,
}: Prefs): readonly Difficulty[] =>
  superhard ? [...difficulties, "superhard"] : difficulties;

/** Outside components: as of now. */
export const prefs = (): Prefs => current;

export function usePrefs(): Prefs {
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

/** True when the system or the player's own switch asks for less motion. */
export function lessMotion(): boolean {
  return (
    current.lessMotion ||
    (typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}
