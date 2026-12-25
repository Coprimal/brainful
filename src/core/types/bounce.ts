import { z } from "zod";
import type { Level } from "../level.ts";
import { DIRS, MAX_SIDE, roomSeen } from "../room.ts";
import type * as sim from "./bounce-sim.ts";
import { levelProblem, MAX_SPRINGS, parseYard, run } from "./bounce-sim.ts";
import { fewest, isLegal, winsWith } from "./bounce-solve.ts";
import type { VerifyResult } from "./common.ts";

// The schema side of Bounce. The rules live in bounce-sim.ts, without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);
const place = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

export const schema = z
  .strictObject({
    ground: rows,
    items: rows,
    throw: z.enum(DIRS),
    springs: z.int().min(1).max(MAX_SPRINGS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** Each spring as its column, its row and its direction. */
export const submissionSchema = z.strictObject({
  springs: z.array(z.tuple([place, place, z.enum(DIRS)])).max(MAX_SPRINGS),
});

export const allowsTimeLimit = false;

export type BounceData = z.infer<typeof schema>;
export type BounceSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly bounce-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<BounceData, sim.BounceData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const yard = data.success ? parseYard(data.data) : null;
  if (!yard) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  const list = sub.data.springs;
  if (list.some(([x, y]) => x >= yard.w || y >= yard.h))
    return { ok: false, reason: "off-the-board" };
  const springs = new Map(list.map(([x, y, dir]) => [y * yard.w + x, dir]));
  if (springs.size < list.length)
    return { ok: false, reason: "two-in-one-cell" };
  if (!isLegal(yard, springs)) return { ok: false, reason: "illegal-springs" };
  return run(yard, springs).end === "in"
    ? { ok: true }
    : { ok: false, reason: "not-solved" };
}

/** The fewest springs that win, and of those the shortest way. */
export function solution(data: unknown): BounceSubmission | null {
  const yard = parseYard(data);
  if (!yard) return null;
  const [best] = fewest(yard).sort(
    (a, b) => a.run.hops.length - b.run.hops.length,
  );
  if (!best) return null;
  const springs = [...best.springs].map(
    ([cell, dir]): BounceSubmission["springs"][number] => [
      cell % yard.w,
      Math.floor(cell / yard.w),
      dir,
    ],
  );
  return { springs };
}

/** An easy level: the ball lands this often at most. */
const DIRECT_HOPS = 6;

/** One spring, where the ball comes to rest without it: only its way is asked. */
export function direct(data: unknown): boolean {
  const yard = parseYard(data);
  if (yard?.springs !== 1) return false;
  const { hops, end } = run(yard, new Map());
  const rest = hops.at(-1)?.to ?? -1;
  if (end !== "stop" && end !== "wall") return false;
  return (winsWith(yard, 1)?.wins ?? []).some(
    (win) => win.springs.has(rest) && win.run.hops.length <= DIRECT_HOPS,
  );
}

/** Whether fewer springs than the level gives are enough. */
export function idle(data: unknown): boolean {
  const yard = parseYard(data);
  if (!yard) return false;
  for (let count = 0; count < yard.springs; count++) {
    const found = winsWith(yard, count);
    if (!found || found.wins.length > 0) return true;
  }
  return false;
}

/** The start, the basket and the gems, then every cell the ball lands on. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const yard = parseYard(data);
  const best = solution(data);
  if (!yard || !best) return "never";
  const springs = new Map(
    best.springs.map(([x, y, dir]) => [y * yard.w + x, dir]),
  );
  const { hops } = run(yard, springs);
  return roomSeen(
    yard,
    [],
    [yard.start, yard.flag, ...yard.gems],
    hops.map(({ to }) => to),
  );
}
