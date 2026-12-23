import type { Difficulty } from "../../core/level.ts";
import { api } from "../api.ts";
import { isRecord } from "../store/guest.ts";
import type { ClientType } from "../types/registry.ts";
import { creationsPath } from "./draft.ts";
import { nextUntitled } from "./untitled.ts";

// What the server has of a player's own levels (or the admin's).

export type Entry = {
  id: string;
  type: string;
  title: string;
  status: string;
  /** Null for a draft. */
  difficulty: Difficulty | null;
  /** Published, or last edited; epoch milliseconds. */
  at: number;
};

const DIFFICULTIES = ["easy", "medium", "hard"] as const;

function readEntry(v: unknown): Entry[] {
  if (!isRecord(v)) return [];
  const { id, type, title, status, difficulty, updatedAt, publishedAt } = v;
  return typeof id === "string" &&
    typeof type === "string" &&
    typeof title === "string" &&
    typeof status === "string" &&
    typeof updatedAt === "number"
    ? [
        {
          id,
          type,
          title,
          status,
          difficulty: DIFFICULTIES.find((d) => d === difficulty) ?? null,
          at: typeof publishedAt === "number" ? publishedAt : updatedAt,
        },
      ]
    : [];
}

export async function fetchEntries(player: string): Promise<Entry[]> {
  const raw = await api("GET", creationsPath(player));
  const list = isRecord(raw) && Array.isArray(raw.entries);
  return (list ? (raw.entries as unknown[]) : []).flatMap(readEntry);
}

export const titlesOf = (entries: Entry[]) => entries.map((e) => e.title);

/** Stores a new, empty draft; the answer has its `id`. */
export async function newLevel(
  player: string,
  type: string,
  editor: NonNullable<ClientType["editor"]>,
  /** The player's word for a level without a title. */
  word: string,
): Promise<unknown> {
  // The list as it is now: the page's may be older.
  const [{ blank }, all] = await Promise.all([editor(), fetchEntries(player)]);
  const title = nextUntitled(titlesOf(all), word);
  const body = { type, title, doc: { level: blank() } };
  return api("POST", creationsPath(player), body);
}
