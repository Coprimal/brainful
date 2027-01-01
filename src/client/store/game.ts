import { useEffect, useState } from "preact/hooks";
import type { LedgerEntry } from "../../core/economy/ledger.ts";
import type { Theme } from "../../core/economy/rules.ts";
import type { Earned } from "../../core/economy/solve.ts";
import type { LevelEntry } from "../../core/level.ts";
import { api, sleep } from "../api.ts";
import { translate } from "../i18n";
import { forgetOwn, own, setOwner } from "../level/site.ts";
import { toast } from "../ui/Toast";
import { ACCOUNT_KEY, createAccount, type Me } from "./account.ts";
import { createGame } from "./facade.ts";
import { createGuest, GUEST_KEY } from "./guest.ts";
import { defaultStore } from "./storage.ts";

// The player's game: progress, stars and purchases, behind one interface, so
// the pages do not know whether it is a guest's (this browser only) or an
// account's (the server).

/** The first solve of a level: what its solved view shows. */
export type Solve = {
  /** Epoch milliseconds. */
  at: number;
  /** How long it took. */
  ms: number;
  hinted: boolean;
  submission: unknown;
};

export type GameState = {
  solves: Readonly<Record<string, Solve>>;
  daySolves: Readonly<Record<string, readonly string[]>>;
  ledger: readonly LedgerEntry[];
  balance: number;
  hearts: readonly string[];
  theme: Theme | null;
  shares: number;
};

export type SolveResult =
  | { ok: true; earned: Earned }
  /** Not saved: the play is unknown (or, for accounts, refused or offline). */
  | {
      ok: false;
      reason: "unknown-play" | "time-up" | "signed-out" | "network";
    };

export type SpendResult =
  | { ok: true }
  | { ok: false; reason: "stars" | "full" | "unknown-play" | "network" };

export type ShopItem =
  "freeze" | "archive" | `theme:${Theme}` | `type:${string}`;

export interface GameBackend {
  /** The latest state; the same object until something changes. */
  state(): GameState;
  subscribe(listener: () => void): () => void;
  /** The clock starts: a new play of the level. Gives the play's id. */
  start(level: LevelEntry, options?: { dailyDay?: string }): Promise<string>;
  /**
   * A verified solve; `ms` is the player's clock. Accounts use the server's,
   * less `guideMs`: the time the guide was open.
   */
  solve(
    playId: string,
    submission: unknown,
    ms: number,
    guideMs?: number,
  ): Promise<SolveResult>;
  /** A lost play, for the type's stats: a wrong solution, or null when out of time. */
  fail(playId: string, submission: unknown): Promise<void>;
  /** The n-th hint (from 1) on a level; one already taken is free. */
  takeHint(levelId: string, n: number): Promise<SpendResult>;
  buy(item: ShopItem): Promise<SpendResult>;
  /** More time for a timed play. */
  extendTime(playId: string): Promise<SpendResult>;
  /** Shows an owned board theme; null: the default look. */
  setTheme(theme: Theme | null): Promise<void>;
  /** Shows at once; rejects, and goes back, when it could not be saved. */
  toggleHeart(levelId: string): Promise<void>;
  /** Counts one share. */
  share(): Promise<void>;
}

/**
 * Dev only: after a hot update, a page opened later loads this module a second
 * time (`game.ts?t=...`). Both must hold the same game, or a solve made on one
 * never shows on the other. A build has no `hot`.
 */
function shared<T>(name: string, create: () => T): T {
  if (!import.meta.hot) return create();
  import.meta.hot.data[name] ??= create();
  return import.meta.hot.data[name];
}

const store = defaultStore();
export const guest = shared("guest", () =>
  createGuest({
    store,
    now: Date.now,
    picks: async (days) => (await own([], days)).picks,
  }),
);
export const account = shared("account", () =>
  createAccount({
    store,
    api,
    now: Date.now,
    wait: sleep,
    onSignedOut: () => toast(translate("session.ended")),
  }),
);

// The levels held are one player's: gone when another one, or none, is signed
// in. Not at the account's first answer when it only confirms its copy here.
const playerId = () => account.me()?.id ?? null;
let player = playerId();
setOwner(player);
account.subscribe(() => {
  const id = playerId();
  if (id === player) return;
  player = id;
  forgetOwn();
  setOwner(id);
});

// Another tab of this browser changed the store.
addEventListener("storage", (e) => {
  if (e.key === GUEST_KEY || e.key === null) guest.refresh();
  if (e.key === ACCOUNT_KEY || e.key === null) account.reload();
});
// Back to a page the browser had frozen: it has missed those.
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  guest.refresh();
  account.reload();
});

export const game = createGame(guest, account);

function useStore<T>(read: () => T): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const update = () => setValue(read);
    update();
    return game.subscribe(update);
  }, []);
  return value;
}

/** The game's state; re-renders when it changes. */
export const useGame = (): GameState => useStore(game.state);

/** The signed-in player, or null for a guest. */
export const useMe = (): Me | null => useStore(account.me);
