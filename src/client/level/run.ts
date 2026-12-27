import type { ComponentType } from "preact";
import type { Difficulty } from "../../core/level.ts";
import type { Solve, SolveResult, SpendResult } from "../store/game.ts";

// What a play of a level reaches beyond its board. The shell knows only this,
// never the player's game, so a play that must not give stars simply has no
// way to. One file per run: its imports show what it can touch.

/** An earlier solve. Not every run knows its time, or if hints helped. */
export type PastSolve = Pick<Solve, "at" | "submission"> & {
  /** Null: not known, so no time is shown. */
  ms: number | null;
  hinted?: boolean;
};

export type RunState = {
  /** Among the player's favorites. */
  hearted: boolean;
  /** Hints of this level already paid for. */
  hintsTaken: number;
  /** The player's stars. */
  balance: number;
  /** Solved at any time, also after "Play again". */
  solvedBefore: boolean;
};

/** What the solved card and the solved view show. Texts are message keys. */
export type RunCard = {
  /** The row of earned stars. */
  stars: boolean;
  /** The line "With hints" or "Without hints". */
  hints: boolean;
  /** Said where a solve gives no stars. */
  note?: string;
  /** Without a next level, in the place of "Home". */
  action?: { label: string; href: string };
};

export type Run = {
  subscribe(listener: () => void): () => void;
  /** The latest state; the same object until something changes. */
  state(): RunState;

  /** Which level it is, beside the type's name: "#12", or a title. */
  label: string;
  /** Who made it, when that is worth saying: "by", a name and its page, if any. */
  by?: { before: string; name: string; href?: string };
  /** Null: not known yet, so no chip. */
  difficulty: Difficulty | null;
  /** Where the back link leads on a page opened directly; else Home. */
  back?: string;
  /** The text of the back link, a message; else only its arrow. */
  backLabel?: string;
  /**
   * The path to share, when the level's own must stay unknown: then nothing
   * leads to the level or its type either.
   */
  page?: string;
  card: RunCard;
  /** A new badge's party waits for this solve. */
  badges: boolean;

  /** The earlier solve, not checked. */
  past(): PastSolve | undefined;
  /** The clock starts. Gives the play's id, never empty. */
  start(): Promise<string>;
  /**
   * A verified solve; `ms` is the player's clock, which stood for `guideMs`
   * while the guide was open.
   */
  solve(
    playId: string,
    submission: unknown,
    ms: number,
    guideMs?: number,
  ): Promise<
    SolveResult | { ok: true; earned: null } | { ok: false; reason: "gone" }
  >;
  /** A lost play: a wrong solution, or null when out of time. */
  fail(playId: string, submission: unknown): Promise<void>;
  /** The type counts as played: its guide no longer opens by itself. */
  markPlayed(): void;
  /** The player's first move, once per page: from now on it can be lost. */
  tried?(): void;
  /** How the n-th hint (from 1) is paid. */
  hint: "free" | ((n: number) => Promise<SpendResult>);
  /** All the hints it ever gives: then none is shown again after a reset. */
  maxHints?: number;

  // Without one of these, its button is not there.
  extendTime?(playId: string): Promise<SpendResult>;
  /** Rejects when it could not be saved. */
  heart?(): Promise<void>;
  /** Counts one share. */
  share?(): Promise<void>;
  /** The player gives the level up for an easier one. */
  gaveUp?(): void;
  feedback?: ComponentType<{ onClose(): void }>;
};
