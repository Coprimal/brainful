import { z } from "zod";
import { LevelFile } from "../../core/level.ts";
import { api, isStatus } from "../api.ts";
import "./strings.ts"; // the page says when a level is gone

const Answer = z.object({
  level: LevelFile,
  /** May be empty. */
  title: z.string(),
  author: z.string(),
  authorId: z.string(),
  /** The player's own level. */
  mine: z.boolean(),
  /** The player's first solve; `ms` is null when its start was not stored. */
  past: z
    .object({
      at: z.number(),
      ms: z.number().nullable(),
      submission: z.unknown(),
    })
    .nullable(),
});

export type CommunityLevel = z.infer<typeof Answer>;

/** A published level of a player; "gone" when there is none (any more). */
export async function communityLevel(
  id: string,
): Promise<CommunityLevel | "gone"> {
  try {
    return Answer.parse(await api("GET", `/api/community/${id}`));
  } catch (e) {
    if (isStatus(e, 404)) return "gone";
    throw e;
  }
}
