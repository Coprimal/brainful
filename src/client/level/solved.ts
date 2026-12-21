// Which levels this browser has solved: a JSON array of level ids in
// localStorage, plus this page's own copy so a failed write still marks it.
// Plan B phase 9 folds this into the guest store.

export const SOLVED_KEY = "brainful.solved.v1";

type Store = Pick<Storage, "getItem" | "setItem">;

const solvedHere = new Set<string>();

function readList(store: Store): string[] {
  try {
    const list: unknown = JSON.parse(store.getItem(SOLVED_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((s) => typeof s === "string") : [];
  } catch {
    return []; // blocked storage or not JSON
  }
}

function defaultStore(): Store | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** Every level solved here, stored or this page only. */
export function solvedIds(
  store: Store | undefined = defaultStore(),
): Set<string> {
  const ids = new Set(solvedHere);
  if (store) for (const id of readList(store)) ids.add(id);
  return ids;
}

export function markSolved(
  id: string,
  store: Store | undefined = defaultStore(),
): void {
  solvedHere.add(id);
  if (!store) return;
  try {
    const list = readList(store);
    if (!list.includes(id)) {
      store.setItem(SOLVED_KEY, JSON.stringify([...list, id]));
    }
  } catch {
    // Storage blocked or full: solved for this page only.
  }
}

/** For tests: forget this page's copy. */
export function resetSolvedHere(): void {
  solvedHere.clear();
}
