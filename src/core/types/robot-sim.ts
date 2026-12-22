import type { VerifyResult } from "./common.ts";

// The rules of the "robot" type, pure and without zod, for robot.ts and the
// client view: a floor plan, a program of up to three rows of slots, and its
// run. A run starts in row 1. Every command read is one step, a call or one
// skipped by its color too; an empty slot costs nothing. After a row's last
// slot the run goes on behind the call. It ends as soon as the last star is
// collected, when the robot leaves the floor, or when nothing is left to do.

export const DIRS = ["n", "e", "s", "w"] as const;
export type Dir = (typeof DIRS)[number];
export const COLORS = ["r", "g", "b"] as const;
export type Color = (typeof COLORS)[number];

/** One list per row; a slot is "" or a command, such as "F", "2" or "bL". */
export type Program = readonly (readonly string[])[];
export type RobotData = {
  /** `.` no floor, `r` `g` `b` floor, `R` `G` `B` floor with a star. */
  rows: string[];
  start: { x: number; y: number; dir: Dir };
  /** How many slots each row has. */
  slots: number[];
  solution: string[][];
};

export const MAX_SIDE = 10;
export const MAX_ROWS = 3;
export const MAX_SLOTS = 8;
export const MAX_STEPS = 1_000;
/** An optional color, then forward, a turn or a row to run. */
export const COMMAND = /^[rgb]?[FLR123]$/;

const DELTA: Record<Dir, [number, number]> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
export const turned = (dir: Dir, by: 1 | 3): Dir =>
  DIRS[(DIRS.indexOf(dir) + by) % 4] as Dir;

/** The floor's color at a cell, or null where there is none. */
export function floorAt(
  rows: readonly string[],
  x: number,
  y: number,
): Color | null {
  const c = (rows[y]?.[x] ?? ".").toLowerCase();
  return c === "." ? null : (c as Color);
}
export const hasStar = (rows: readonly string[], x: number, y: number) =>
  /[RGB]/.test(rows[y]?.[x] ?? ".");

/** One command read; the place and the way it looks after it. */
export type Step = {
  row: number;
  slot: number;
  /** Its color is not the floor's: it did nothing. */
  skipped: boolean;
  x: number;
  y: number;
  dir: Dir;
};
/** `endless`: it would go on for ever (or for over MAX_STEPS steps). */
export type Outcome = "solved" | "crashed" | "stopped" | "endless";
/** After a crash the last step stands on the cell without a floor. */
export type Run = { outcome: Outcome; steps: Step[] };

type Frame = { row: number; next: number; entries: string[] };

/** Runs a program of known commands. Never throws, always ends. */
export function run(d: RobotData, program: Program): Run {
  let { x, y, dir } = d.start;
  const steps: Step[] = [];
  const taken = new Set<string>();
  const stars = d.rows.join("").replace(/[^RGB]/g, "").length;
  // How the rows still open were entered: entering one again in the very same
  // way, without having left it, can only repeat for ever.
  const open = new Set<string>();
  const stack: Frame[] = [];
  const enter = (row: number, from?: Frame): boolean => {
    const entry = `${row} ${x} ${y} ${dir} ${taken.size}`;
    if (open.has(entry)) return false;
    open.add(entry);
    // Nothing is left behind a call in the last place: its row is done.
    if (from) Object.assign(from, { row, next: 0 }).entries.push(entry);
    else stack.push({ row, next: 0, entries: [entry] });
    return true;
  };
  enter(0);
  for (;;) {
    const top = stack.at(-1);
    if (!top) return { outcome: "stopped", steps };
    const { row } = top;
    const code = program[row] ?? [];
    const after = (from: number) => {
      const i = code.findIndex((c, k) => k >= from && c !== "");
      return i < 0 ? code.length : i;
    };
    const slot = after(top.next);
    const command = code[slot];
    if (!command) {
      for (const entry of top.entries) open.delete(entry);
      stack.pop();
      continue;
    }
    if (steps.length >= MAX_STEPS) return { outcome: "endless", steps };
    top.next = slot + 1;
    const does = command.at(-1) as string;
    const skipped = command.length > 1 && command[0] !== floorAt(d.rows, x, y);
    let outcome: Outcome | null = null;
    if (!skipped) {
      if (does === "L" || does === "R") dir = turned(dir, does === "L" ? 3 : 1);
      else if (does === "F") {
        x += DELTA[dir][0];
        y += DELTA[dir][1];
        if (!floorAt(d.rows, x, y)) outcome = "crashed";
        else if (hasStar(d.rows, x, y)) taken.add(`${x} ${y}`);
        if (taken.size === stars) outcome = "solved";
      } else {
        const last = after(top.next) >= code.length;
        if (!enter(Number(does) - 1, last ? top : undefined))
          outcome = "endless";
      }
    }
    steps.push({ row, slot, skipped, x, y, dir });
    if (outcome) return { outcome, steps };
  }
}

/** Whether a program has this level's rows and slots, and known commands. */
export function fits(slots: readonly number[], program: unknown): boolean {
  return (
    Array.isArray(program) &&
    program.length === slots.length &&
    program.every(
      (code, row) =>
        Array.isArray(code) &&
        code.length === slots[row] &&
        code.every(
          (c) =>
            c === "" ||
            (typeof c === "string" &&
              COMMAND.test(c) &&
              !(Number(c.at(-1)) > slots.length)),
        ),
    )
  );
}

const inRange = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

/** What is wrong with a level's data, or null. It runs the solution once. */
export function levelProblem(data: unknown): string | null {
  const { rows, start, slots, solution } = (data ?? {}) as Partial<RobotData>;
  if (!Array.isArray(rows) || !inRange(rows.length, 1, MAX_SIDE))
    return `rows: needs 1 to ${MAX_SIDE}`;
  if (!rows.every((r) => typeof r === "string" && /^[.rgbRGB]+$/.test(r)))
    return "rows: only . r g b R G B";
  const w = (rows[0] as string).length;
  if (w > MAX_SIDE || rows.some((r) => r.length !== w))
    return `rows: all of one length, at most ${MAX_SIDE}`;
  if (!/[RGB]/.test(rows.join(""))) return "rows: no star";
  if (
    !start ||
    !inRange(start.x, 0, w - 1) ||
    !inRange(start.y, 0, rows.length - 1) ||
    !DIRS.includes(start.dir)
  )
    return "start: a cell and one of n e s w";
  if (!floorAt(rows, start.x, start.y) || hasStar(rows, start.x, start.y))
    return "start: must be floor without a star";
  if (
    !Array.isArray(slots) ||
    !inRange(slots.length, 1, MAX_ROWS) ||
    !slots.every((n) => inRange(n, 1, MAX_SLOTS))
  )
    return `slots: 1 to ${MAX_ROWS} rows of 1 to ${MAX_SLOTS}`;
  if (!fits(slots, solution)) return "solution: does not fit the slots";
  const { outcome } = run(data as RobotData, solution as Program);
  return outcome === "solved" ? null : `solution: ${outcome}`;
}

/** `verify` after parsing: the level's slots, then one run. */
export function check(d: RobotData, program: Program): VerifyResult {
  if (!fits(d.slots, program)) return { ok: false, reason: "does-not-fit" };
  const { outcome } = run(d, program);
  return outcome === "solved" ? { ok: true } : { ok: false, reason: outcome };
}
