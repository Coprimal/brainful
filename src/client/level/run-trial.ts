import type { Run, RunState } from "./run.ts";

const STATE: RunState = {
  hearted: false,
  hintsTaken: 0,
  balance: 0,
  solvedBefore: false,
};

/** The author's test play of a draft: nothing is kept, and nothing is paid. */
export function trialRun({
  label,
  difficulty,
  back,
  onSolve,
}: Pick<Run, "label" | "difficulty"> & {
  /** The editor's address. */
  back: string;
  /** A verified solve, for the editor to keep. */
  onSolve(submission: unknown): void;
}): Run {
  return {
    subscribe: () => () => {},
    state: () => STATE,
    label,
    difficulty,
    back,
    backLabel: "level.exitTest",
    card: {
      stars: false,
      hints: false,
      action: { label: "level.backToEditor", href: back },
    },
    badges: false,
    past: () => undefined,
    start: async () => "trial",
    async solve(_playId, submission) {
      onSolve(submission);
      return { ok: true, earned: null };
    },
    async fail() {},
    markPlayed() {},
    hint: "free",
  };
}
