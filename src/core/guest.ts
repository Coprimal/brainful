import type { LevelEntry } from "./level.ts";

/**
 * How many levels of each type a guest can solve before signing in. Held in
 * the browser only: a guest's solves are nowhere else.
 */
export const GUEST_LEVELS = 20;

/**
 * Whether the level `id` waits for a sign-in. `entries`: the published levels
 * of its type; without the level in it (the list did not load) nothing does.
 */
export function guestLocked(
  entries: readonly Pick<LevelEntry, "id" | "type">[],
  solved: Readonly<Record<string, unknown>>,
  id: string,
): boolean {
  const type = entries.find((l) => l.id === id)?.type;
  if (type === undefined || Object.hasOwn(solved, id)) return false;
  const done = entries.filter(
    (l) => l.type === type && Object.hasOwn(solved, l.id),
  );
  return done.length >= GUEST_LEVELS;
}
