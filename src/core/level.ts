import { z } from "zod";
import { LEVEL_ID } from "./level-id.ts";

export const LevelId = z.string().regex(LEVEL_ID);

export const LocaleText = z.object({
  en: z.string().min(1),
  vi: z.string().min(1),
});

export const Credit = z.object({
  name: z.string().min(1),
  url: z.url({ protocol: /^https?$/ }).optional(),
});

// A hint: written by the level's author, at most 200 characters per language,
// never the answer.
export const Hint = z.object({
  en: z.string().min(1).max(200),
  vi: z.string().min(1).max(200),
});

/** The bands a rank by effort can give. */
export const Ranked = z.enum(["easy", "medium", "hard"]);

export const Difficulty = z.enum([...Ranked.options, "superhard"]);

export const DIFFICULTY_ORDER: Readonly<Record<Difficulty, number>> = {
  easy: 0,
  medium: 1,
  hard: 2,
  superhard: 3,
};

/** "YYYY-MM-DD" that is a real calendar date (rejects 2026-02-31). */
const CalendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "not a real calendar date");

export const Level = z.object({
  id: LevelId,
  type: z.string().min(1),
  difficulty: Difficulty,
  /**
   * The machine's first guess of how hard it is, for ranking the levels of its
   * type: any number that grows with the work, with one meaning per type.
   */
  effort: z.number().min(0).optional(),
  /** The level's number within its type: fixed once stamped, never reused. */
  no: z.int().min(1).max(9999),
  prompt: LocaleText.optional(),
  credit: Credit,
  /** The day it was published (UTC), stamped together with `no`. */
  added: CalendarDate,
  timeLimit: z.int().min(30).max(3600).optional(),
  hints: z.array(Hint).min(1).max(3).optional(),
  data: z.unknown(),
});

/**
 * A level file as it is contributed: `no` and `added` are missing until
 * `pnpm levels:stamp` writes them, once, when the level is published.
 */
export const LevelFile = Level.partial({ no: true, added: true });

/**
 * A level file as it lies on disk: without a `difficulty` it gets one from its
 * `effort`. Not for the players' own levels, which always have one.
 */
export const LevelSource = LevelFile.partial({ difficulty: true });

export type LevelId = z.infer<typeof LevelId>;
export type LocaleText = z.infer<typeof LocaleText>;
export type Credit = z.infer<typeof Credit>;
export type Hint = z.infer<typeof Hint>;
export type Ranked = z.infer<typeof Ranked>;
export type Difficulty = z.infer<typeof Difficulty>;
export type Level = z.infer<typeof Level>;
export type LevelFile = z.infer<typeof LevelFile>;
export type LevelSource = z.infer<typeof LevelSource>;

/** Whether the level is in one of the bands a rank can give. */
export const ranked = <T extends { difficulty: Difficulty }>(
  level: T,
): level is T & { difficulty: Ranked } =>
  Ranked.safeParse(level.difficulty).success;

/** One row of a type's light list (`/data/types/<type>.json`): no board. */
export type LevelEntry = Pick<
  Level,
  "id" | "type" | "no" | "difficulty" | "added" | "timeLimit"
> & {
  /** The machine's first guess of how hard it is (skill.ts). */
  guess?: number;
};

/** What `/data/levels/<id>.json` holds; `next` is the type's next one, easy to hard. */
export type LevelBody = { level: Level; next?: string };
