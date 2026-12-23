import { ADMIN_OWNER } from "../../core/creation.ts";
import { LEVEL_ID } from "../../core/level-id.ts";
import { HttpError } from "../api.ts";
import { isRecord } from "../store/guest.ts";
import type { DraftStatus } from "./draft.ts";
import type { EditorResult } from "./editor.ts";
import type { CheckResult } from "./evaluate.ts";

// The pure part of publishing: what each answer means for the player. The
// texts are keys of strings.ts.

/** What a level still needs before it can be published; null: nothing. */
export function missingFor({
  found,
  result,
  solved,
  titleError,
}: {
  found: EditorResult;
  result: CheckResult | null;
  solved: boolean;
  titleError: boolean;
}): string | null {
  if ("problems" in found) return "publish.unfinished";
  if (!result) return "publish.checking";
  if (result.status !== "fine") return "publish.unchecked";
  if (!solved) return "publish.unsolved";
  return titleError ? "publish.badTitle" : null;
}

/** Why nothing was published. */
export type Refusal = {
  text: string;
  /** The page's draft is out of date: only a new load helps. */
  reload?: boolean;
  /** Main levels only: the level that has this board. */
  same?: Added;
  /** Main levels only: what the check said, in English. */
  detail?: string;
};

/** `why`: the status that kept the last edits from being saved. */
export function unsaved(why: DraftStatus, owner: string): Refusal {
  if (why === "signed-out" && owner === ADMIN_OWNER) {
    return { text: "save.adminEnded" };
  }
  const known = ["signed-out", "elsewhere", "gone", "refused"].includes(why);
  if (known) return { text: `save.${why}` };
  return { text: why === "conflict" ? "publish.conflict" : "publish.offline" };
}

const REASONS = [
  "wrong",
  "stale",
  "daily-limit",
  "published-before",
  "removed-before",
];

/** Null: it is published. */
export function refusalOf(answer: unknown): Refusal | null {
  if (isRecord(answer) && answer.ok === true) return null;
  const reason =
    isRecord(answer) && REASONS.find((one) => one === answer.reason);
  if (!reason) return { text: "common.failed" };
  return { text: `publish.${reason}`, reload: reason === "stale" };
}

/** The same for what `api` throws. */
export function failureOf(e: unknown): Refusal {
  if (!(e instanceof HttpError)) return { text: "publish.lost" };
  if (e.status === 401) return { text: "publish.signed-out", reload: true };
  if (e.status === 404) return { text: "edit.notFound", reload: true };
  if (e.status === 409) return { text: "save.gone", reload: true };
  if (e.status === 400) return { text: "publish.refused" };
  return { text: "publish.busy" }; // 429 and 5xx
}

/** A main level and its number. */
export type Added = { id: string; no: number };

/** From an answer or from the page's address; null for anything odd. */
export const readAdded = (id: unknown, no: unknown): Added | null =>
  typeof id === "string" &&
  LEVEL_ID.test(id) &&
  /^[1-9]\d{0,5}$/.test(String(no))
    ? { id, no: Number(no) }
    : null;

/** Keeps the message over the reload that the new file brings. */
export const addedPath = ({ id, no }: Added) => `/create?added=${id}&no=${no}`;

/** What `POST /dev/levels` says. */
export function readDevAnswer(raw: unknown): Added | Refusal {
  const { ok, reason, id, no, message } = isRecord(raw) ? raw : {};
  const level = readAdded(id, no);
  if (ok === true && level) return level;
  if (reason === "duplicate" && level) {
    return { text: "publish.duplicate", same: level };
  }
  if (reason === "invalid" && typeof message === "string") {
    return { text: "publish.invalid", detail: message };
  }
  return { text: "common.failed" };
}
