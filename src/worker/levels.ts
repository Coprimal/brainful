import { levels } from "~levels";
import type { Level } from "../core/level.ts";

// The hand-made levels: the files of `levels/`, bundled. Within `src/worker`
// only `catalogue.ts` and `iq.ts` (its puzzles are all hand-made) may import
// this file; every other reader there asks `catalogue.ts`.

export { levels };

/** All of them that are published, in one list. */
export const allLevels: readonly Level[] = [...levels.values()];
