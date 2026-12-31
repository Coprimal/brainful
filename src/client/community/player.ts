import { z } from "zod";
import { api, isStatus } from "../api.ts";

const count = z.number();
const Answer = z.object({
  nickname: z.string(),
  /** Without the parts the player does not show. */
  stats: z.object({
    stars: count.optional(),
    streak: z.object({ current: count, best: count }).optional(),
    solved: z
      .object({
        easy: count,
        medium: count,
        hard: count,
        superhard: count.default(0), // an older server does not send it
        types: z.record(z.string(), count),
      })
      .optional(),
    doors: count.optional(),
    badges: z.array(z.string()).optional(),
  }),
});

export type PublicPlayer = z.infer<typeof Answer>;

/** What everybody may see of a player; "gone" when there is no such page. */
export async function publicPlayer(id: string): Promise<PublicPlayer | "gone"> {
  try {
    return Answer.parse(
      await api("GET", `/api/players/${encodeURIComponent(id)}`),
    );
  } catch (e) {
    if (isStatus(e, 404)) return "gone";
    throw e;
  }
}
