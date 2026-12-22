import type { Rating } from "../../core/rating.ts";
import { type LevelType, levelType } from "../../core/registry.ts";

// The check of a level somebody is making: can it be solved, in one way only,
// and how hard is it. A Web Worker of its own, because the searches take up to
// seconds, and because it needs every type's rules and zod: the page imports
// only types from here, and talks to it through evaluate.ts.

export type Question = {
  type: string;
  data: unknown;
  /** As `verify` takes it, when the document knows one. Not checked here. */
  solution?: unknown;
};

export type Evaluation =
  /** Also for data that is no valid level: nothing can solve that. */
  | { status: "unsolvable" }
  /** `second` differs from the known one; null when the type cannot show it. */
  | { status: "several"; second: unknown }
  /** The budget or the time was used up. */
  | { status: "unknown" }
  | { status: "fine"; rating: Rating };

/** No budget is passed: each type brings its own, in its own units. */
export function evaluate(
  type: LevelType,
  raw: unknown,
  solution?: unknown,
): Evaluation {
  const parsed = type.schema.safeParse(raw);
  if (!parsed.success) return { status: "unsolvable" };
  const { data } = parsed;
  const known = solution ?? type.solution(data) ?? null;
  // Without a known one `another` cannot tell "no solution" from a spent
  // budget, and neither can `solution`: only `unique` can.
  const found =
    known !== null && type.another
      ? type.another(data, known)
      : type.unique?.(data);
  if (typeof found === "object") {
    return { status: "several", second: found.submission };
  }
  if (found === "multiple") return { status: "several", second: null };
  if (found === "none") return { status: "unsolvable" };
  if (found === "unknown" || (!found && known === null)) {
    return { status: "unknown" };
  }
  const rating = type.rate?.(data) ?? "unrated";
  return rating === "unrated"
    ? { status: "unknown" }
    : { status: "fine", rating };
}

// Whatever throws here reaches the page as the worker's `error` event.
globalThis.onmessage = ({ data }: MessageEvent<Question>) => {
  const type = levelType(data.type);
  if (!type) throw new Error("unknown level type");
  postMessage(evaluate(type, data.data, data.solution));
};
postMessage("ready");
