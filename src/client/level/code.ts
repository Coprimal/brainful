import type { Level } from "../../core/level.ts";

/** A level's code within its type, "#n" (levels have no names). */
export function levelCode(level: Pick<Level, "no">): string {
  return `#${level.no}`;
}
