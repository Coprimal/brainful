// Which puzzle types the player has played, so the guide opens by itself only on
// the first level of a type: a JSON array of type names in localStorage, plus
// this page's own copy so a failed write never reopens it.

export const SEEN_KEY = "brainful.help.seen.v1";

type Store = Pick<Storage, "getItem" | "setItem">;

const seenHere = new Set<string>();

/** The stored list; throws when storage cannot be read at all. */
function readSeen(store: Store): string[] {
  const text = store.getItem(SEEN_KEY);
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list) ? list.filter((s) => typeof s === "string") : [];
  } catch {
    return []; // not JSON: start over
  }
}

function defaultStore(): Store | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** Never played, and storage readable (blocked storage: no auto-open). */
export function shouldAutoOpen(
  type: string,
  store: Store | undefined = defaultStore(),
): boolean {
  if (!store || seenHere.has(type)) return false;
  try {
    return !readSeen(store).includes(type);
  } catch {
    return false;
  }
}

export function markPlayed(
  type: string,
  store: Store | undefined = defaultStore(),
): void {
  seenHere.add(type);
  if (!store) return;
  try {
    const list = readSeen(store);
    if (!list.includes(type)) {
      store.setItem(SEEN_KEY, JSON.stringify([...list, type]));
    }
  } catch {
    // Storage blocked or full: played for this page only.
  }
}

/** For tests: forget this page's copy. */
export function resetSeenHere(): void {
  seenHere.clear();
}
