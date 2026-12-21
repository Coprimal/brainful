import type { LedgerEntry } from "../../core/economy/ledger.ts";
import { type Api, isStatus, retry } from "../api.ts";
import type { Account } from "./account.ts";
import {
  type GameData,
  GUEST_KEY,
  type Guest,
  isRecord,
  readData,
} from "./guest.ts";
import { parseJson, readText, removeText, type Store } from "./storage.ts";

// Signing in: whose game this is, and what the guest had played goes along.
// Only the guest's own store is ever sent to an account, never the copy of
// another account, and it is emptied only once the server has all of it.

/** Under the worker's limit, with room for the JSON around the items. */
const CHUNK_BYTES = 12 * 1024;
const MAX_SHARES = 1_000_000;

export type ImportBody = {
  solves: Record<string, unknown>;
  spends: LedgerEntry[];
  daySolves: Record<string, string[]>;
  hearts: string[];
  shares: number;
};

/**
 * A guest's game as the bodies of `POST /api/progress/import`, to be sent in
 * order: the spends need the stars of the solves, the day solves need the
 * solves. Empty when there is nothing to send.
 */
export function importChunks(data: GameData): ImportBody[] {
  const chunks: ImportBody[] = [];
  let size = CHUNK_BYTES;
  /** The chunk with room for this item. */
  const into = (item: unknown): ImportBody => {
    const bytes = new TextEncoder().encode(JSON.stringify(item)).length + 8;
    size += bytes;
    if (size > CHUNK_BYTES) {
      size = bytes;
      chunks.push({
        solves: {},
        spends: [],
        daySolves: {},
        hearts: [],
        shares: 0,
      });
    }
    return chunks[chunks.length - 1];
  };
  for (const [id, solve] of Object.entries(data.solves)) {
    into([id, solve]).solves[id] = solve;
  }
  const spends = data.ledger.filter((e) => e.kind === "spend");
  for (const row of spends.sort((a, b) => a.at - b.at)) {
    into(row).spends.push(row);
  }
  for (const [day, ids] of Object.entries(data.daySolves)) {
    for (const id of ids) {
      const { daySolves } = into([day, id]);
      daySolves[day] ??= [];
      daySolves[day].push(id);
    }
  }
  for (const id of data.hearts) into(id).hearts.push(id);
  if (data.shares > 0) {
    into(data.shares).shares = Math.min(data.shares, MAX_SHARES);
  }
  return chunks;
}

/** What `enter` has to say, for a message. */
export type Notice =
  /**
   * The guest's progress is in the account now, but for: stars that were not
   * for a solve (only an account earns those for good), solves the server
   * refused, and spends without the stars for them.
   */
  | { kind: "moved"; bonus: number; solves: number; spends: number }
  /** Nothing was lost, the next visit tries again. */
  | { kind: "not-moved" }
  /** The sign-in did not work; this is a guest again. */
  | { kind: "failed" }
  /** Signed in or not, the server cannot be asked: the next visit does. */
  | { kind: "unfinished" };

type Deps = {
  store: Store | undefined;
  account: Account;
  guest: Pick<Guest, "refresh">;
  api: Api;
  wait(ms: number): Promise<void>;
  notify(notice: Notice): void;
};

const count = (v: unknown) =>
  Array.isArray(v) ? v.length : typeof v === "number" ? v : 0;

/** Sends the guest's game, if any, to the signed-in account. */
async function importGuest(deps: Deps) {
  const { store, account, guest, api, wait, notify } = deps;
  const text = readText(GUEST_KEY, store);
  const data = readData(parseJson(text));
  const chunks = importChunks(data);
  const id = account.me()?.id;
  if (!id || chunks.length === 0) return;
  // Another sign-in, here or in another tab: the rest is not this player's.
  const live = () => account.me()?.id === id;
  let solves = 0;
  let spends = 0;
  for (const chunk of chunks) {
    const result = await retry(
      () => api("POST", "/api/progress/import", chunk),
      { tries: 6, wait, live },
    );
    if (!live()) return;
    if (isRecord(result)) {
      solves += count(result.refused);
      spends += count(result.droppedSpends);
    }
  }
  // Emptied only if nobody played on as a guest meanwhile, in another tab.
  if (readText(GUEST_KEY, store) === text) removeText(GUEST_KEY, store);
  guest.refresh();
  // It is all in the account: from here on nothing is "not moved".
  await retry(() => account.sync(), { tries: 4, wait, live }).catch(() => {});
  if (!live()) return;
  if (data.theme && account.state().theme === null) {
    await account.setTheme(data.theme).catch(() => {}); // could not be paid
  }
  const bonus = data.ledger
    .filter((e) => e.kind === "earn" && e.reason !== "solve")
    .reduce((sum, e) => sum + e.amount, 0);
  notify({ kind: "moved", bonus, solves, spends });
}

/**
 * On every visit of a signed-in player; `fresh`: they come from signing in,
 * so a failure is worth a message. False: that sign-in is still to be
 * finished, by the next visit.
 */
export async function enter(deps: Deps, fresh: boolean): Promise<boolean> {
  const { account, wait, notify } = deps;
  try {
    await retry(() => account.sync(), { tries: fresh ? 4 : 1, wait });
  } catch (e) {
    if (!fresh) return true;
    // The cookie may be there while the page shows a guest, who has no way to
    // sign out: so it goes, or the sign-in stays to be finished.
    const over =
      isStatus(e, 401) ||
      (await account.signOut().then(
        () => true,
        () => false,
      ));
    notify({ kind: over ? "failed" : "unfinished" });
    return over;
  }
  try {
    await importGuest(deps);
  } catch {
    if (fresh) notify({ kind: "not-moved" });
  }
  return true;
}
