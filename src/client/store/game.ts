import { useEffect, useState } from "preact/hooks";
import type { LedgerEntry } from "../../core/economy/ledger.ts";
import type { Theme } from "../../core/economy/rules.ts";
import type { Earned } from "../../core/economy/solve.ts";
import type { LevelEntry } from "../../core/level.ts";
import { allLevels } from "../level/data.ts";
import { createGuest, GUEST_KEY } from "./guest.ts";
import { defaultStore } from "./storage.ts";

// The player's game: progress, stars and purchases, behind one interface, so
// the pages do not know whether it is a guest's (this browser only) or, from
// phase 12, an account's (the server).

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

export type ShopItem = "freeze" | "archive" | `theme:${Theme}`;

export interface GameBackend {
  /** The latest state; the same object until something changes. */
  state(): GameState;
  subscribe(listener: () => void): () => void;
  /** The clock starts: a new play of the level. Gives the play's id. */
  start(level: LevelEntry, options?: { dailyDay?: string }): Promise<string>;
  /** A verified solve; `ms` is the player's clock (accounts use the server's). */
  solve(playId: string, submission: unknown, ms: number): Promise<SolveResult>;
  /** The n-th hint (from 1) on a level; one already taken is free. */
  takeHint(levelId: string, n: number): Promise<SpendResult>;
  buy(item: ShopItem): Promise<SpendResult>;
  /** More time for a timed play. */
  extendTime(playId: string): Promise<SpendResult>;
  toggleHeart(levelId: string): Promise<void>;
  /** Counts one share. */
  share(): Promise<void>;
}

const guest = createGuest({
  store: defaultStore(),
  now: Date.now,
  levels: allLevels,
});

// Another tab of this browser changed the store.
addEventListener("storage", (e) => {
  if (e.key === GUEST_KEY || e.key === null) guest.refresh();
});

export const game: GameBackend = guest;

/** The game's state; re-renders when it changes. */
export function useGame(): GameState {
  const [state, setState] = useState(game.state());
  useEffect(() => {
    const read = () => setState(game.state());
    read();
    return game.subscribe(read);
  }, []);
  return state;
}
