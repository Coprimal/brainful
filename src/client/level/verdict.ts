import type { Difficulty, Level } from "../../core/level.ts";
import { isLocalAdmin, useAdmin } from "../admin.ts";
import { api } from "../api.ts";

// How hard a level is to the admin, kept in the repository (scripts/verdicts.ts):
// only the dev server can write it.

/** A dev server for a blind test (vite.config.ts): a level's page hides its difficulty. */
export const BLIND = import.meta.env.DEV && !!import.meta.env.VITE_BLIND;

/** Whether this is the local site, where the admin judges levels. */
export const useJudge = (): boolean => useAdmin() && isLocalAdmin();

/** With the board that was played: the level may get another one later. */
export const sendVerdict = (
  { type, id, difficulty, data }: Level,
  verdict: Difficulty,
  note = "",
) =>
  api("POST", "/dev/verdicts", {
    type,
    id,
    label: BLIND ? null : difficulty,
    verdict,
    note: note.trim() || undefined,
    data,
  });
