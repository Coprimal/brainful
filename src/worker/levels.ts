import { levels } from "~levels";
import type { Level } from "../core/level.ts";

export { levels };

/** Every published level: one list, so the daily picks sort it only once. */
export const allLevels: readonly Level[] = [...levels.values()];
