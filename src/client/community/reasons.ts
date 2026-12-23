import { z } from "zod";
import {
  isCreationId,
  REPORT_REASONS,
  type ReportReason,
} from "../../core/creation.ts";

// The pure part of the admin's lists: the server's answer and its reasons.

const Reason = z.enum(REPORT_REASONS);
const level = {
  id: z.string().refine(isCreationId),
  type: z.string(),
  /** May be empty. */
  title: z.string(),
  author: z.string(),
};
const Reported = z.object({
  ...level,
  difficulty: z.enum(["easy", "medium", "hard"]),
  plays: z.number(),
  solves: z.number(),
  /** How many players gave each. */
  reasons: z.partialRecord(Reason, z.number()),
});
const Removed = z.object({ ...level, reason: Reason.nullable() });

/** `GET /api/admin/reports`. */
export const ReportLists = z.object({
  open: z.array(Reported),
  removed: z.array(Removed),
});
export type ReportLists = z.infer<typeof ReportLists>;
export type Reported = z.infer<typeof Reported>;
export type Removed = z.infer<typeof Removed>;

/** The reasons given, the most frequent one first. */
export const byCount = (reasons: Reported["reasons"]) =>
  REPORT_REASONS.flatMap((reason): [ReportReason, number][] => {
    const n = reasons[reason];
    return n ? [[reason, n]] : [];
  }).sort(([, a], [, b]) => b - a);
