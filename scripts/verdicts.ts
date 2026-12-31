// How hard the admin finds a board: verdicts/<type>.json, committed, what the
// ratings are measured against. The dev server (level-data.ts) answers
// `POST /dev/verdicts` with this. Node only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { z } from "zod";
import { utcDay } from "../src/core/day.ts";
import { Difficulty, LevelId, Ranked } from "../src/core/level.ts";
import { boardKey } from "./check-level.ts";
import { devPost } from "./publish-level.ts";

const Verdict = z.object({
  id: LevelId,
  /** The difficulty the judge saw; null: none, a blind verdict. */
  label: Difficulty.nullable(),
  verdict: Ranked,
  note: z.string().trim().min(1).max(500).optional(),
  /** The day (UTC). */
  at: z.string(),
  /** The board itself: the level may get another one, or never be published. */
  data: z.unknown(),
});
export type Verdict = z.infer<typeof Verdict>;

const Given = Verdict.omit({ at: true })
  .extend({ type: z.string() })
  // Only a known type has boards, so `type` is safe in a path after this.
  .refine(({ type, data }) => boardKey(type, data) !== undefined);

const fileOf = (root: string, type: string) =>
  join(root, "verdicts", `${type}.json`);

/** The verdicts on a type's boards, oldest first. */
export function readVerdicts(root: string, type: string): Verdict[] {
  let text: string;
  try {
    text = readFileSync(fileOf(root, type), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  return z.array(Verdict).parse(JSON.parse(text));
}

/**
 * Adds a verdict, in place of an earlier one on the same board under the same
 * id and label. Synchronous, so two requests cannot lose one.
 */
export function saveVerdict(
  root: string,
  { type, id, label, verdict, note, data }: z.infer<typeof Given>,
): void {
  const board = boardKey(type, data);
  const others = readVerdicts(root, type).filter(
    (v) => v.id !== id || v.label !== label || boardKey(type, v.data) !== board,
  );
  const all: Verdict[] = [
    ...others,
    { id, label, verdict, note, at: utcDay(Date.now()), data },
  ];
  mkdirSync(join(root, "verdicts"), { recursive: true });
  writeFileSync(fileOf(root, type), `${JSON.stringify(all, null, 2)}\n`);
}

/** Answers a request to /dev/verdicts; never rejects. */
export const verdictRoute = (
  root: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> =>
  devPost(req, res, Given, (body) => {
    saveVerdict(root, body);
    return { ok: true };
  });
