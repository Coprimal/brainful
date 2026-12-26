import {
  parseJson,
  readText,
  removeText,
  storeKey,
  writeText,
} from "../store/storage.ts";

// Where hints are limited, one that was paid and not shown yet is kept over a
// reload: only one can be, as it is shown before the next one is paid.

const KEY = storeKey("hint.paid");

/** Before the n-th hint is paid: its answer may never come. */
export const keepHint = (levelId: string, n: number) =>
  writeText(KEY, JSON.stringify([levelId, n]));

/** It was shown, or could not be paid. */
export const dropHint = () => removeText(KEY);

/** The number of the kept hint; 0: none of this level. */
export function keptHint(levelId: string): number {
  const kept = parseJson(readText(KEY));
  if (!Array.isArray(kept) || kept[0] !== levelId) return 0;
  return typeof kept[1] === "number" ? kept[1] : 0;
}
