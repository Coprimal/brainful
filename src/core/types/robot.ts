import { z } from "zod";
import { canonical } from "../canonical.ts";
import type { Level } from "../level.ts";
import {
  type Exam,
  mirrors,
  relabel,
  type Turn,
  turnCell,
  turnRows,
} from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./robot-sim.ts";
import {
  COLORS,
  COMMAND,
  check,
  DIRS,
  levelProblem,
  MAX_ROWS,
  MAX_SIDE,
  MAX_SLOTS,
} from "./robot-sim.ts";

// The schema side of the "robot" type. The rules live in robot-sim.ts without
// zod, so the client view shares them. The bounds below only cap the work
// early; `levelProblem` is the authority. A search for a program is not
// feasible, so the level stores one, and the guard runs it.

const Slot = z.string().max(2).regex(COMMAND).or(z.literal(""));
const Program = z.array(z.array(Slot).max(MAX_SLOTS)).max(MAX_ROWS);

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE),
    start: z.strictObject({ x: z.int(), y: z.int(), dir: z.enum(DIRS) }),
    slots: z.array(z.int()).min(1).max(MAX_ROWS),
    solution: Program,
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ program: Program });

export const allowsTimeLimit = false;

export type RobotData = z.infer<typeof schema>;
export type RobotSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly robot-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RobotData, sim.RobotData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.program);
}

/** The stored program, which the schema has run. */
export function solution(data: unknown): RobotSubmission | null {
  const d = schema.safeParse(data);
  return d.success ? { program: d.data.solution } : null;
}

/** The program is a plain list of moves: no row is called, no color asked. */
export function direct(data: unknown): boolean {
  const program = solution(data)?.program;
  return !!program && program.flat().every((c) => /^[FLR]?$/.test(c));
}

/** Where a direction points after the turn. */
function turnDir(dir: sim.Dir, turn: Turn): sim.Dir {
  const k = DIRS.indexOf(dir);
  const to = turn & 1 ? 3 - k : k;
  const flipped = turn & (to % 2 ? 2 : 4);
  return DIRS[flipped ? (to + 2) % 4 : to];
}

export const exam: Exam = {
  seconds: [180, 470, 700],
  // The player never sees the stored program.
  look(data) {
    const { solution: _, ...seen } = data as RobotData;
    return canonical(seen);
  },
  vary(data, turn, shuffled) {
    const { rows, start, slots, solution } = data as RobotData;
    const colors = shuffled(COLORS);
    const upper = (list: readonly string[]) => list.map((c) => c.toUpperCase());
    const repaint = relabel(
      [...COLORS, ...upper(COLORS)],
      [...colors, ...upper(colors)],
    );
    // A command's color is a small letter; its R is a turn, not a red star.
    const sides = mirrors(turn) ? ["R", "L"] : ["L", "R"];
    const recode = relabel([...COLORS, "L", "R"], [...colors, ...sides]);
    return {
      rows: turnRows(rows, turn).map(repaint),
      start: {
        ...turnCell(start, rows[0].length, rows.length, turn),
        dir: turnDir(start.dir, turn),
      },
      slots,
      solution: solution.map((code) => code.map(recode)),
    };
  },
};
