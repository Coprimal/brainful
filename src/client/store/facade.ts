import type { LevelEntry } from "../../core/level.ts";
import type { Account } from "./account.ts";
import type { GameBackend } from "./game.ts";

// One game for the pages: the account's when signed in, else the guest's.

type Play = {
  on: GameBackend;
  id: string;
  level: LevelEntry;
  options?: { dailyDay?: string };
};

export function createGame(guest: GameBackend, account: Account): GameBackend {
  const current = (): GameBackend => (account.me() ? account : guest);
  const plays = new Map<string, Play>();

  async function startOn(
    on: GameBackend,
    level: LevelEntry,
    options?: Play["options"],
  ): Promise<Play> {
    return { on, id: await on.start(level, options), level, options };
  }
  /**
   * The play where it began, also when the player changed since: a guest's
   * stays a guest's, and goes to the account with the next import. Without an
   * account any more (sign-out, expired) it goes on as a guest's.
   */
  async function playOf(playId: string): Promise<Play | undefined> {
    let play = plays.get(playId);
    if (play?.on === account && !account.me()) {
      play = await startOn(guest, play.level, play.options);
      plays.set(playId, play);
    }
    return play;
  }

  return {
    state: () => current().state(),
    subscribe(listener) {
      const stops = [guest.subscribe(listener), account.subscribe(listener)];
      return () => {
        for (const stop of stops) stop();
      };
    },
    async start(level, options) {
      const play = await startOn(current(), level, options);
      plays.set(play.id, play);
      return play.id;
    },
    async solve(playId, submission, ...time) {
      const play = await playOf(playId);
      if (!play) return { ok: false, reason: "unknown-play" };
      const result = await play.on.solve(play.id, submission, ...time);
      if (result.ok || result.reason !== "signed-out") return result;
      // The session ended with this very solve.
      const again = await playOf(playId);
      return again && again !== play
        ? again.on.solve(again.id, submission, ...time)
        : result;
    },
    async fail(playId, submission) {
      const play = plays.get(playId);
      await play?.on.fail(play.id, submission);
    },
    async extendTime(playId) {
      const play = await playOf(playId);
      return play
        ? play.on.extendTime(play.id)
        : { ok: false, reason: "unknown-play" };
    },
    takeHint: (...args) => current().takeHint(...args),
    buy: (...args) => current().buy(...args),
    setTheme: (...args) => current().setTheme(...args),
    toggleHeart: (...args) => current().toggleHeart(...args),
    share: () => current().share(),
  };
}
