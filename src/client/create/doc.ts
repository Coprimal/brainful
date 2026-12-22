import { isRecord } from "../store/guest.ts";
import { fingerprint } from "./draft.ts";
import type { EditorModule } from "./editor.ts";

// What a draft stores as its `doc`, and the undo steps of the level in it.

/** The author's own solve, good for the level whose `data` gives this hash. */
export type Solved = { hash: string; submission: unknown };

/** `level` is the type's own document. An edit of it leaves out `solved`. */
export type Stored = { level: unknown; solved?: Solved };

export const hashOf = (data: unknown) => fingerprint(JSON.stringify(data));

/** Null when the type cannot read the level; an old solve is left out. */
export function readStored(
  raw: unknown,
  editor: Pick<EditorModule, "read" | "toData">,
): Stored | null {
  const level = isRecord(raw) ? editor.read(raw.level) : null;
  if (!isRecord(raw) || level === null) return null;
  const { solved } = raw;
  const now = editor.toData(level);
  return isRecord(solved) && "data" in now && solved.hash === hashOf(now.data)
    ? { level, solved: { hash: solved.hash, submission: solved.submission } }
    : { level };
}

export const MAX_STEPS = 200;

/** The levels before and after the one shown, the nearest one last. */
export type History = {
  past: readonly unknown[];
  future: readonly unknown[];
  /** The newest step's, while the next edit may still be part of it. */
  join?: object;
};

export const NO_HISTORY: History = { past: [], future: [] };

/** After an edit; `before` is the level it changed. */
export function record(
  { past, join: last }: History,
  before: unknown,
  join?: object,
): History {
  if (join && join === last) return { past, future: [], join };
  return { past: [...past, before].slice(-MAX_STEPS), future: [], join };
}

type Step = { level: unknown; history: History };

/** Null when there is nothing to undo; `now` is the level shown. */
export function undo({ past, future }: History, now: unknown): Step | null {
  if (past.length === 0) return null;
  const history = { past: past.slice(0, -1), future: [...future, now] };
  return { level: past.at(-1), history };
}

/** Null when there is nothing to redo. */
export function redo({ past, future }: History, now: unknown): Step | null {
  if (future.length === 0) return null;
  const history = { past: [...past, now], future: future.slice(0, -1) };
  return { level: future.at(-1), history };
}
