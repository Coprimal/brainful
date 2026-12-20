import type { Locale } from "../i18n";

// The pure part of the guide engine (no DOM, no i18n runtime): the beat script
// and the timer chain that plays it. Demo.tsx draws it.

/** A CSS selector inside the stage, or a point in stage fractions (0 to 1). */
export type HandTarget = string | { x: number; y: number };

export type DemoBeat = {
  /** Ms this beat stays before the next one. */
  ms: number;
  caption: Record<Locale, string>;
  /** Where the hand goes in this beat; none: the hand fades out. */
  hand?: {
    to: HandTarget;
    /** "tap" presses with a ripple; "drag" holds and moves from `from`. */
    action?: "tap" | "drag";
    /** A drag starts here; none: from where the hand already is. */
    from?: HandTarget;
  };
};

/** Rest after the last beat, before the loop restarts. */
export const LOOP_PAUSE = 1200;
/** How often a hidden tab looks again. */
export const HIDDEN_RETRY = 500;
const MAX_WORDS = 7;

export const nextBeat = (index: number, length: number): number =>
  index + 1 < length ? index + 1 : 0;

/** Ms from this beat to the next one; the last one adds the loop's pause. */
export const beatDelay = (script: DemoBeat[], index: number): number =>
  script[index].ms + (index === script.length - 1 ? LOOP_PAUSE : 0);

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

function badTarget(t: unknown): boolean {
  if (typeof t === "string") return t.trim() === "";
  if (!t || typeof t !== "object") return true;
  const { x, y } = t as { x: unknown; y: unknown };
  return [x, y].some((v) => typeof v !== "number" || !(v >= 0 && v <= 1));
}

/**
 * The problems of a script, none when it is fine (guides' tests assert `[]`):
 * at most 2 distinct captions, each of 7 words or fewer in both locales, a
 * positive time per beat, and hand targets that are a selector or fractions.
 */
export function checkScript(script: DemoBeat[]): string[] {
  const out: string[] = [];
  if (script.length === 0) out.push("empty script");
  if (new Set(script.map((b) => b.caption?.en)).size > 2) {
    out.push("more than 2 captions");
  }
  script.forEach((b, i) => {
    if (!(b.ms > 0)) out.push(`beat ${i}: ms must be positive`);
    for (const l of ["en", "vi"] as const) {
      const c = b.caption?.[l];
      if (typeof c !== "string" || c.trim() === "") {
        out.push(`beat ${i}: no ${l} caption`);
      } else if (wordCount(c) > MAX_WORDS) {
        out.push(`beat ${i}: ${l} caption has more than ${MAX_WORDS} words`);
      }
    }
    for (const k of ["to", "from"] as const) {
      const t = b.hand?.[k];
      if (t !== undefined && badTarget(t)) out.push(`beat ${i}: bad hand.${k}`);
    }
    if (b.hand && b.hand.to === undefined) out.push(`beat ${i}: no hand.to`);
  });
  return out;
}

/**
 * Plays the script once and loops it: `onBeat(index, loop)` at 0 now, then one
 * timer at a time. Reduced motion (`still`): the last beat once, no timer at
 * all. A hidden tab waits (the beat is kept). Returns the stop that clears the
 * timer.
 */
export function runScript(
  script: DemoBeat[],
  opts: { still: boolean; hidden?: () => boolean },
  onBeat: (index: number, loop: number) => void,
): () => void {
  const last = script.length - 1;
  if (last < 0) return () => {};
  if (opts.still) {
    onBeat(last, 0);
    return () => {};
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let index = 0;
  let loop = 0;
  const wait = (ms: number) => {
    timer = setTimeout(() => {
      if (opts.hidden?.()) return wait(HIDDEN_RETRY);
      const n = nextBeat(index, script.length);
      if (n === 0) loop++;
      index = n;
      onBeat(index, loop);
      wait(beatDelay(script, index));
    }, ms);
  };
  onBeat(0, 0);
  wait(beatDelay(script, 0));
  return () => clearTimeout(timer);
}
