import { utcDay } from "../../core/day.ts";
import {
  type Badge,
  badgeCounts,
  type PlayerState,
} from "../../core/economy/badges.ts";
import type { LevelEntry } from "../../core/level.ts";
import type { GameState } from "../store/game.ts";

// Which badges a change of the game unlocked, and when to celebrate them:
// never over a running puzzle, and only for a signed-in player. A guest has to
// sign in for badges, and admin mode only looks at them.

/** The solved board and its sheen come first. */
const DELAY_MS = 900;

type Deps = {
  game: { state(): GameState; subscribe(listener: () => void): () => void };
  /** Whose game it is; undefined for a guest. */
  player(): string | undefined;
  /** In admin mode, or it is not known yet. */
  admin(): boolean;
  levels(): Promise<readonly LevelEntry[]>;
  types: readonly string[];
  now(): number;
  /** Another tab made the change: that one celebrates. */
  hidden(): boolean;
  show(badges: Badge[]): void;
};

/** From now on, calls `show` with the badges each change unlocks. */
export function watchBadges(deps: Deps): () => void {
  const { game, player, admin, levels, types, now, hidden, show } = deps;
  let before = game.state();
  let owner = player();
  /** Once each: a favorite taken back and given again is no news. */
  const shown = new Set<string>();

  async function compare(from: GameState, to: GameState, by: typeof owner) {
    const all = await levels();
    const has = (state: GameState) => {
      const full: PlayerState = {
        ...state,
        levels: all,
        today: utcDay(now()),
      };
      return badgeCounts(full, types).filter((b) => b.count >= b.badge.goal);
    };
    const old = new Set(has(from).map(({ badge }) => badge.id));
    const fresh = has(to)
      .map(({ badge }) => badge)
      .filter(({ id }) => !old.has(id) && !shown.has(id));
    if (fresh.length === 0 || by !== player()) return;
    for (const { id } of fresh) shown.add(id);
    show(fresh);
  }

  return game.subscribe(() => {
    const from = before;
    const to = game.state();
    before = to;
    if (owner !== player()) {
      // Another player's game is not something this one just did.
      owner = player();
      shown.clear();
      return;
    }
    if (from === to || hidden() || !owner || admin()) return;
    // Also keeps the count out of the click that made the change.
    setTimeout(() => {
      compare(from, to, owner).catch(() => {}); // no level list: no party
    }, DELAY_MS);
  });
}

let pending: Badge[] = [];
const listeners = new Set<() => void>();
const publish = () => {
  for (const listener of listeners) listener();
};

/** Celebrates these badges, as soon as nothing is in the way. */
export function celebrate(badges: readonly Badge[]): void {
  pending = [...pending, ...badges];
  publish();
}

/** The badges waiting for their party, which are then no longer waiting. */
export function takePending(): Badge[] {
  const taken = pending;
  pending = [];
  return taken;
}
export const hasPending = (): boolean => pending.length > 0;

export function onPending(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let boardDone = false;
/** The level page says when its board is solved: until then nothing pops up. */
export function setBoardDone(done: boolean): void {
  boardDone = done;
}
export const isBoardDone = (): boolean => boardDone;
