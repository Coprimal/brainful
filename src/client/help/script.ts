import type { Locale } from "../i18n";

// The pure part of the guides (no DOM, no i18n runtime): the instruction text
// and its check, and the reduced-motion query. TraceDemo.tsx draws the demo.

/** The instruction: one short sentence per locale, shown all the time. */
export type DemoText = Record<Locale, string>;

/** A row of the guide's keyboard help: key-cap labels (shown as-is in every
 * locale) and what they do. */
export type KeyRow = { keys: readonly string[]; text: DemoText };

const MAX_WORDS = 12;

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** True when the player asked the system for less motion. */
export function prefersStill(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The problems of an instruction, none when it is fine: one sentence of
 * MAX_WORDS words or fewer in both locales. */
export function checkText(text: DemoText | undefined): string[] {
  const out: string[] = [];
  for (const l of ["en", "vi"] as const) {
    const c = text?.[l];
    if (typeof c !== "string" || c.trim() === "") out.push(`no ${l} text`);
    else if (wordCount(c) > MAX_WORDS) {
      out.push(`${l} text has more than ${MAX_WORDS} words`);
    }
  }
  return out;
}
