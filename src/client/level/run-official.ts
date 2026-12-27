import type { Level } from "../../core/level.ts";
import { markPlayed } from "../help/seen";
import { type GameState, game } from "../store/game.ts";
import { gaveUp, tried, won } from "../store/skill.ts";
import { levelCode } from "./code.ts";
import type { Run, RunState } from "./run.ts";
import { BLIND } from "./verdict.ts";

/** A level of the site, played in the player's game: progress and stars. */
export function officialRun(
  level: Level,
  {
    dailyDay,
    feedback,
  }: {
    /** Opened from the archive: the day it was the puzzle of. */
    dailyDay?: string;
    feedback: Run["feedback"];
  },
): Run {
  const read = ({ solves, hearts, balance, ledger }: GameState): RunState => ({
    hearted: hearts.includes(level.id),
    hintsTaken: ledger.filter(
      (e) => e.reason === "hint" && e.levelId === level.id,
    ).length,
    balance,
    solvedBefore: Object.hasOwn(solves, level.id),
  });
  // Read again only when the game changed, so the state stays the same object.
  let from = game.state();
  let state = read(from);
  return {
    subscribe: game.subscribe,
    state() {
      const now = game.state();
      if (now !== from) {
        from = now;
        state = read(now);
      }
      return state;
    },
    label: levelCode(level),
    difficulty: BLIND ? null : level.difficulty,
    card: { stars: true, hints: true, note: "level.practice" },
    badges: true,
    past: () => game.state().solves[level.id],
    start: () => game.start(level, { dailyDay }),
    solve(...args) {
      // Before it is saved, and also when that fails: it is solved.
      if (!read(game.state()).solvedBefore) won(level.type, level.id);
      return game.solve(...args);
    },
    fail: game.fail,
    markPlayed: () => markPlayed(level.type),
    tried: () => tried(level.type, level.id, game.state().solves),
    gaveUp: () => gaveUp(level.type, level.id, game.state().solves),
    hint: (n) => game.takeHint(level.id, n),
    extendTime: game.extendTime,
    heart: () => game.toggleHeart(level.id),
    share: game.share,
    feedback,
  };
}
