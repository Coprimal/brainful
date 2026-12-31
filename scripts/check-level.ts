// The checks of one level by itself, for `pnpm levels:check` and for
// publishing on the dev server. No side effects: check-levels.ts runs and
// exits when it is loaded.
import type { ZodError } from "zod";
import { canonical } from "../src/core/canonical.ts";
import { type Level, type LevelFile, ranked } from "../src/core/level.ts";
import { levelType } from "../src/core/registry.ts";

export type Problem = { rule: string; msg: string };

export function issues(e: ZodError): string {
  return e.issues
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

/** Equal for two levels of one type with the same board; undefined if invalid. */
export function boardKey(type: string, data: unknown): string | undefined {
  const parsed = levelType(type)?.schema.safeParse(data);
  return parsed?.success ? `${type} ${canonical(parsed.data)}` : undefined;
}

/**
 * Keys of `raw` that the schema dropped from `parsed`: some schemas (prompt,
 * credit, a type's data) strip unknown keys instead of rejecting them.
 */
function unknownKeys(raw: unknown, parsed: unknown, at: string): Problem[] {
  if (Array.isArray(raw)) {
    if (!Array.isArray(parsed)) return [];
    return raw.flatMap((v, i) => unknownKeys(v, parsed[i], `${at}[${i}]`));
  }
  if (
    typeof raw !== "object" ||
    raw === null ||
    typeof parsed !== "object" ||
    parsed === null
  ) {
    return [];
  }
  return Object.entries(raw).flatMap(([k, v]) =>
    Object.hasOwn(parsed, k)
      ? unknownKeys(v, (parsed as Record<string, unknown>)[k], `${at}.${k}`)
      : [
          {
            rule: "unknown-key",
            msg: `key "${k}" at ${at} is not in the schema`,
          },
        ],
  );
}

/** What is wrong with one level; `raw` is the same level before parsing. */
export function checkLevel(level: LevelFile, raw: unknown): Problem[] {
  const lt = levelType(level.type);
  if (lt === undefined) {
    return [{ rule: "type", msg: `unknown level type "${level.type}"` }];
  }
  const problems: Problem[] = [];
  const fail = (rule: string, msg: string) => problems.push({ rule, msg });
  if (level.timeLimit !== undefined && !lt.allowsTimeLimit) {
    fail("time-limit", `type "${level.type}" does not allow timeLimit`);
  }
  if (level.difficulty === "superhard") {
    if (!lt.superhard) {
      fail("superhard", `type "${level.type}" has no super hard levels`);
    }
    if (level.timeLimit !== undefined) {
      fail("time-limit", "a super hard level never has a timeLimit");
    }
  }
  if (lt.timed !== undefined && ranked(level)) {
    const timed = lt.timed.includes(level.difficulty);
    if (timed !== (level.timeLimit !== undefined)) {
      fail(
        "time-limit",
        `a level of type "${level.type}" and difficulty "${level.difficulty}" ${timed ? "needs a" : "has no"} timeLimit`,
      );
    }
  }
  const data = lt.schema.safeParse(level.data);
  if (!data.success) {
    fail("data-schema", issues(data.error));
    return problems;
  }
  problems.push(...unknownKeys(raw, { ...level, data: data.data }, "$"));
  const least = lt.minSeconds?.(data.data) ?? 0;
  if (level.timeLimit !== undefined && level.timeLimit < least) {
    fail(
      "time-limit",
      `a timeLimit of ${level.timeLimit} seconds is too short: this level needs at least ${least}`,
    );
  }
  if (level.difficulty === "easy" && lt.direct?.(data.data) === false) {
    fail(
      "too-hard",
      "an easy level must be solvable step by step, without trying anything out",
    );
  }
  const view = lt.seen?.(data.data);
  if (view === "never") {
    fail("hidden", "a cell the player needs is hidden from all four sides");
  } else if (view === "lost") {
    fail("hidden", "a piece can't be seen in the first view");
  } else if (view === "turned" && level.difficulty === "easy") {
    fail("hidden", "an easy level must show every cell in the first view");
  }
  if (lt.idle?.(data.data)) {
    fail("idle", "the level can be solved without what its type is about");
  }
  const flaw = lt.flaw?.(data.data) ?? null;
  if (flaw !== null) fail("flaw", flaw);
  if (lt.unique !== undefined) {
    const result = lt.unique(data.data);
    if (result !== "unique") {
      fail(
        "unique",
        `the level must have exactly one solution, got: ${result}`,
      );
    }
    return problems;
  }
  const answer = lt.solution(data.data);
  if (answer === null) {
    fail("solvable", "no solution found");
    return problems;
  }
  // A new level has no `no` and `added` yet; `verify` does not read them.
  const result = lt.verify({ ...level, data: data.data } as Level, answer);
  if (!result.ok) {
    fail(
      "solvable",
      `the type's solution does not pass verify: ${result.reason ?? "wrong"}`,
    );
  }
  return problems;
}
