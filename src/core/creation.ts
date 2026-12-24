import { cleanText } from "./nickname.ts";

// Levels made by players. Without zod: the client's editor loads this too.

export const MAX_DRAFTS = 50;
export const MAX_PUBLISHED_A_DAY = 5;
/** Of the document's JSON text, in UTF-8. */
export const MAX_DOC_BYTES = 12 * 1024;
export const TITLE_MAX = 40; // code points
/** Why a player reports a level, and why the admin removes one. */
export const REPORT_REASONS = [
  "offensive-title",
  "broken",
  "copied",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
/**
 * Owns what the admin makes without signing in, on requests with `?as=admin`.
 * Not a player: it has no row in `players`, whose ids are UUIDs.
 */
export const ADMIN_OWNER = "admin";
/** Owns the levels that stay when their author's account goes. No player either. */
export const DELETED_OWNER = "deleted";

const ID = /^made-[a-z0-9]{12}$/;
const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

/** No official level's id starts with `made-`. */
export const isCreationId = (id: string) => ID.test(id);

export function newCreationId(): string {
  let id = "made-";
  while (id.length < 17) {
    const [n = 255] = crypto.getRandomValues(new Uint8Array(1));
    // 252 = 7 × 36: the bytes above it would favor the first characters.
    if (n < 252) id += ID_CHARS.charAt(n % 36);
  }
  return id;
}

/** The title the worker would store (trimmed, may be empty), or null. */
export const cleanTitle = (input: string): string | null =>
  input.trim() === "" ? "" : cleanText(input, TITLE_MAX);
