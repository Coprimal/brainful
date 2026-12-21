// localStorage that never throws: it can be blocked (private mode), full, or
// hold something another version wrote.

export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const storeKey = (name: string): string => `brainful.${name}`;

export function defaultStore(): Store | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** The stored text; undefined when storage cannot be read, null when unset. */
export function readText(
  key: string,
  store: Store | undefined = defaultStore(),
): string | null | undefined {
  try {
    return store?.getItem(key);
  } catch {
    return undefined;
  }
}

/** False when it could not be saved. */
export function writeText(
  key: string,
  text: string,
  store: Store | undefined = defaultStore(),
): boolean {
  if (!store) return false;
  try {
    store.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

export function removeText(
  key: string,
  store: Store | undefined = defaultStore(),
): void {
  try {
    store?.removeItem(key);
  } catch {
    // Blocked: there is nothing stored either.
  }
}

/** The parsed JSON; undefined when unset, unreadable or not JSON. */
export function parseJson(text: string | null | undefined): unknown {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}
