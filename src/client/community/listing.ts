import { isCreationId } from "../../core/creation.ts";
import type { Difficulty } from "../../core/level.ts";
import { isRecord } from "../store/guest.ts";

// The pure part of the Community tab: its address and the server's answer.

export const COMMUNITY_PAGE = 24; // the same in src/worker/community.ts
const MAX_PAGE = 9999; // the server takes a longer number for the first page
export const FILTERS = ["easy", "medium", "hard"] as const;

/** What the address of a type's page says; `sort` is left out for "new". */
export type View = {
  tab?: "community";
  difficulty?: Difficulty;
  sort?: "played";
  page?: number;
};

const params = ({ tab, difficulty, sort, page = 1 }: View) => {
  const q = new URLSearchParams();
  if (tab) q.set("tab", tab);
  if (difficulty) q.set("difficulty", difficulty);
  if (sort) q.set("sort", sort);
  if (page > 1) q.set("page", String(page));
  return q;
};

/** /type/:type with this view. */
export function typeHref(type: string, view: View): string {
  const q = params(view);
  return `/type/${type}${q.size > 0 ? `?${q}` : ""}`;
}

/** The API's path for a page of a type's community levels. */
export function listPath(type: string, view: Omit<View, "tab">): string {
  const page = Math.min(MAX_PAGE, view.page ?? 1);
  const q = params({ ...view, page });
  q.set("type", type);
  return `/api/community?${q}`;
}

export type Entry = {
  id: string;
  /** Empty for a level without one. */
  title: string;
  difficulty: Difficulty;
  author: string;
  plays: number;
  solves: number;
};
/** `total`: the levels on all pages. */
export type Listing = { entries: Entry[]; total: number };

function readEntry(v: unknown): Entry[] {
  if (!isRecord(v)) return [];
  const { id, title, author, plays, solves } = v;
  const difficulty = FILTERS.find((d) => d === v.difficulty);
  return typeof id === "string" &&
    isCreationId(id) &&
    typeof title === "string" &&
    typeof author === "string" &&
    typeof plays === "number" &&
    typeof solves === "number" &&
    difficulty
    ? [{ id, title, difficulty, author, plays, solves }]
    : [];
}

/** The server's answer; undefined when it is not a list. */
export const readListing = (raw: unknown): Listing | undefined =>
  isRecord(raw) && Array.isArray(raw.entries) && typeof raw.total === "number"
    ? { entries: raw.entries.flatMap(readEntry), total: raw.total }
    : undefined;

/** Rounded down: 100 only when everybody solved it. */
export const solvedPercent = (plays: number, solves: number): number =>
  Math.floor((100 * solves) / plays);
