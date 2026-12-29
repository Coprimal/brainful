import { REPORT_REASONS, type ReportReason } from "../../core/creation.ts";
import type { Difficulty } from "../../core/level.ts";
import { api } from "../api.ts";
import { plain } from "../i18n.ts";
import { isRecord } from "../store/guest.ts";
import type { ClientType } from "../types/registry.ts";
import { creationsPath, draftsClosing } from "./draft.ts";
import { nextUntitled, untitledNumber } from "./untitled.ts";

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
  plays: number;
  solves: number;
  /** Why the admin removed it; null unless the status is "removed". */
  removedReason: ReportReason | null;
};

const DIFFICULTIES = ["easy", "medium", "hard"] as const;

function readEntry(v: unknown): Entry[] {
  if (!isRecord(v)) return [];
  const { id, type, title, status, difficulty, updatedAt, publishedAt } = v;
  const { plays, solves, removedReason } = v;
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
          plays: typeof plays === "number" ? plays : 0,
          solves: typeof solves === "number" ? solves : 0,
          removedReason:
            REPORT_REASONS.find((r) => r === removedReason) ?? null,
        },
      ]
    : [];
}

/** The server's list; an entry that is none is left out. */
export const readEntries = (raw: unknown): Entry[] =>
  isRecord(raw) && Array.isArray(raw.entries)
    ? raw.entries.flatMap(readEntry)
    : [];

export const fetchEntries = async (player: string): Promise<Entry[]> =>
  readEntries(await api("GET", creationsPath(player)));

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
  const title = nextUntitled(titlesOf(all), plain(word));
  const body = { type, title, doc: { level: blank() } };
  return api("POST", creationsPath(player), body);
}

/** Stores a copy as a new draft; the answer has its `id`. */
export async function copyLevel(
  player: string,
  id: string,
  /** As the page knows it: the server's may be newer. */
  shown: string,
  /** The player's word for a level without a title. */
  word: string,
): Promise<unknown> {
  await draftsClosing(); // its last edit belongs in the copy
  const all = await fetchEntries(player);
  const title = all.find((e) => e.id === id)?.title ?? shown;
  const untitled = plain(word);
  const body =
    untitledNumber(title, untitled) === undefined
      ? {}
      : { title: nextUntitled(titlesOf(all), untitled) };
  return api("POST", creationsPath(player, `/${id}/copy`), body);
}
