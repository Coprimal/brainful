import type { TapFrame } from "./tap.ts";

// The pure part of a drag demo (no DOM): it runs on the tap demo's clock
// (tap.ts), where a drag is two targets, its start and its end, and the hand
// stays down between them. DragDemo.tsx draws it.

/** What the hand does at a target. */
export type Kind = "tap" | "start" | "end";

/** The glove's scale while it is down. */
const DOWN = 0.9;

/** The glove's scale in frame f: down from a drag's start until its end. */
export function gloveScale(f: TapFrame, kinds: readonly Kind[]): number {
  const kind = kinds[f.to];
  const landed = f.taps > f.to;
  if (f.phase === "glide") return kind === "end" ? DOWN : 1;
  if (f.phase === "rest") return kind === "start" ? DOWN : 1;
  if (f.phase !== "press") return 1;
  if ((kind === "start" && landed) || (kind === "end" && !landed)) return DOWN;
  return 1 - 0.1 * f.press;
}
