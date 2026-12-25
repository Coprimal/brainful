import {
  COLORS,
  type Color,
  DIRS,
  type Dir,
  hasStar,
  type Outcome,
  type Program,
  type RobotData,
  run,
} from "../../../core/types/robot-sim.ts";

// The pure part of the "robot" board: how a program is edited, the pictures a
// run goes through, what lies where under the map, and the hint. The run is
// the core's own, so the view and verify agree. No DOM, no i18n.

export type { Color, Outcome, Program, RobotData };
export type Spot = { row: number; slot: number };
export type Point = { x: number; y: number };

// ---- The program. While it is edited, a slot may hold a color alone. ----

export const emptyOf = (d: RobotData): Program =>
  d.slots.map((n) => Array<string>(n).fill(""));

export const colorOf = (slot: string): Color | null =>
  COLORS.find((c) => slot.startsWith(c)) ?? null;
/** The white tool beside the colors: it takes a slot's color off. */
export const PLAIN = "w";
/** The command without its color, or "". */
export const commandOf = (slot: string) => slot.replace(/^[rgbw]/, "");
export const codeAt = (p: Program, at: Spot) => p[at.row]?.[at.slot] ?? "";

/** What runs and is handed in: a color without a command is nothing yet. */
export const clean = (p: Program): string[][] =>
  p.map((row) => row.map((c) => (commandOf(c) ? c : "")));

function set(p: Program, at: Spot, code: string): Program {
  if (codeAt(p, at) === code) return p;
  return p.map((row, r) =>
    r === at.row ? row.map((c, s) => (s === at.slot ? code : c)) : row,
  );
}

/**
 * A tool used on a slot: a command goes in and the slot keeps its color, a
 * color goes on or, when it is there, off; PLAIN takes any color off; ""
 * empties the slot.
 */
export function use(p: Program, at: Spot, tool: string): Program {
  if (tool === "") return set(p, at, "");
  const code = codeAt(p, at);
  if (tool === PLAIN) return set(p, at, commandOf(code));
  if (colorOf(tool))
    return set(p, at, (colorOf(code) === tool ? "" : tool) + commandOf(code));
  return set(p, at, (colorOf(code) ?? "") + tool);
}

/** Two slots change places. */
export const swap = (p: Program, a: Spot, b: Spot): Program =>
  set(set(p, a, codeAt(p, b)), b, codeAt(p, a));

export const sameSpot = (a?: Spot | null, b?: Spot | null) =>
  a?.row === b?.row && a?.slot === b?.slot;

/** The slot `by` places on, over the ends of the rows; stays at both ends. */
export function along(d: RobotData, at: Spot, by: 1 | -1): Spot {
  const slot = at.slot + by;
  if (slot >= 0 && slot < (d.slots[at.row] ?? 0)) return { ...at, slot };
  const row = at.row + by;
  const n = d.slots[row];
  if (n === undefined) return at;
  return { row, slot: by > 0 ? 0 : n - 1 };
}

/** The same place in the row above or below, as far as that row goes. */
export function across(d: RobotData, at: Spot, by: 1 | -1): Spot {
  const n = d.slots[at.row + by];
  if (n === undefined) return at;
  return { row: at.row + by, slot: Math.min(at.slot, n - 1) };
}

/** What a level offers: the calls only where its program has use for them,
 * the colors only where the floor has several. */
export function toolsOf(d: RobotData): { commands: string[]; colors: Color[] } {
  const calls =
    d.slots.length > 1 || d.solution.flat().some((c) => /\d$/.test(c));
  const floor = d.rows.join("").toLowerCase();
  const colors = COLORS.filter((c) => floor.includes(c));
  return {
    commands: [
      "F",
      "L",
      "R",
      ...(calls ? d.slots.map((_, i) => `${i + 1}`) : []),
    ],
    colors: colors.length > 1 ? colors : [],
  };
}

/** Color marks are only of use where there are several colors. */
export const marked = (d: RobotData) => toolsOf(d).colors.length > 0;

// ---- The run, as pictures. ----

export type Frame = {
  x: number;
  y: number;
  /** Degrees from north, clockwise; it never jumps back at a full turn. */
  angle: number;
  /** The stars already taken, as "x y". */
  taken: ReadonlySet<string>;
  /** The slot just read; none at the start. */
  at?: Spot;
  skipped?: boolean;
  /** How long this picture stands, in ms. */
  ms: number;
};
export type Film = { frames: Frame[]; outcome: Outcome };

/** A move, a turn, a call and a skipped command (ms). */
const MS = { move: 300, turn: 240, call: 170, skip: 90 };
/** A longer run plays faster, so that none takes much longer than this. */
const MOST_MS = 10_000;
/** A robot that falls stands this far over the edge. */
const OVER = 0.62;

export const startFrame = (d: RobotData): Frame => ({
  x: d.start.x,
  y: d.start.y,
  angle: DIRS.indexOf(d.start.dir) * 90,
  taken: new Set(),
  ms: 0,
});

export function filmOf(d: RobotData, program: Program): Film {
  const p = clean(program);
  const { outcome, steps } = run(d, p);
  let last = startFrame(d);
  let dir: Dir = d.start.dir;
  const frames = [last];
  for (const [i, s] of steps.entries()) {
    const turn = (DIRS.indexOf(s.dir) - DIRS.indexOf(dir) + 4) % 4;
    dir = s.dir;
    const moved = s.x !== last.x || s.y !== last.y;
    const star = `${s.x} ${s.y}`;
    const fell = outcome === "crashed" && i === steps.length - 1;
    last = {
      x: fell ? last.x + (s.x - last.x) * OVER : s.x,
      y: fell ? last.y + (s.y - last.y) * OVER : s.y,
      angle: last.angle + (turn === 3 ? -90 : turn * 90),
      taken:
        hasStar(d.rows, s.x, s.y) && !last.taken.has(star)
          ? new Set([...last.taken, star])
          : last.taken,
      at: { row: s.row, slot: s.slot },
      skipped: s.skipped,
      ms: s.skipped ? MS.skip : moved ? MS.move : turn ? MS.turn : MS.call,
    };
    frames.push(last);
  }
  const all = frames.reduce((sum, f) => sum + f.ms, 0);
  const pace = Math.min(1, MOST_MS / all);
  return { outcome, frames: frames.map((f) => ({ ...f, ms: f.ms * pace })) };
}

/** Whether the program already takes every star. */
export const works = (d: RobotData, p: Program) =>
  run(d, clean(p)).outcome === "solved";

/** The program of a review, only when it works; else an empty one. */
export function reviewProgram(d: RobotData, submission: unknown): Program {
  const p = (submission as { program?: unknown } | null)?.program;
  const ok =
    Array.isArray(p) &&
    p.length === d.slots.length &&
    p.every(
      (row) => Array.isArray(row) && row.every((c) => typeof c === "string"),
    );
  return ok && works(d, p as Program) ? (p as Program) : emptyOf(d);
}

/** The stored command of the first slot that differs; null when the program
 * works, whatever it looks like. */
export function nextHint(
  d: RobotData,
  p: Program,
): { at: Spot; program: Program } | null {
  if (works(d, p)) return null;
  const now = clean(p);
  for (const [row, codes] of d.solution.entries())
    for (const [slot, code] of codes.entries())
      if (now[row]?.[slot] !== code) {
        const at = { row, slot };
        return { at, program: set(p, at, code) };
      }
  return null;
}

// ---- The panel under the map, in units of one slot with its gap. ----

/** A tile's size: the rest of the unit is the gap. */
export const TILE = 0.88;
/** From one row of slots to the next, and from the rows to the tools. */
const ROW_H = 1.12;
const GAP = 0.22;
/** Between the commands and the colors on one line. */
const APART = 0.35;
/** Room at both ends of a row's strip. */
export const EDGE = 0.1;

export type Panel = {
  w: number;
  h: number;
  /** Without the tools. */
  rowsH: number;
  rows: { x: number; y: number; w: number; h: number; badge: Point }[];
  /** The middle of a slot. */
  slot(at: Spot): Point;
  tools: ({ tool: string } & Point)[];
};

export function panelOf(d: RobotData): Panel {
  const { commands, colors } = toolsOf(d);
  // The colors stand beside the commands where there is room.
  const paints = colors.length > 0 ? [...colors, PLAIN] : [];
  const beside = paints.length > 0 && commands.length + paints.length < 9;
  const lines = beside
    ? [[...commands, "", null, ...paints]]
    : [[...commands, ""], paints].filter((l) => l.length > 0);
  const widthOf = (line: (string | null)[]) =>
    line.reduce((sum, tool) => sum + (tool === null ? APART : 1), 0);
  const longest = Math.max(...d.slots);
  const rowW = longest + 1 + 2 * EDGE;
  const w = Math.max(rowW, ...lines.map(widthOf));
  // The rows start under each other, so that their slots line up.
  const left = (w - rowW) / 2;
  const middle = (row: number) => row * ROW_H + 0.5 + EDGE / 2;
  const rowsH = d.slots.length * ROW_H;
  return {
    w,
    h: rowsH + GAP + lines.length,
    rowsH,
    rows: d.slots.map((n, row) => ({
      x: left,
      y: middle(row) - 0.5,
      w: n + 1 + 2 * EDGE,
      h: 1,
      badge: { x: left + EDGE + 0.5, y: middle(row) },
    })),
    slot: ({ row, slot }) => ({
      x: left + EDGE + 1.5 + slot,
      y: middle(row),
    }),
    tools: lines.flatMap((line, i) =>
      line.flatMap((tool, k) =>
        tool === null
          ? []
          : {
              tool,
              x: (w - widthOf(line)) / 2 + widthOf(line.slice(0, k)) + 0.5,
              y: rowsH + GAP + i + 0.5,
            },
      ),
    ),
  };
}

const near = (a: Point, p: Point) =>
  Math.abs(p.x - a.x) <= 0.5 && Math.abs(p.y - a.y) <= 0.56;

/** The slot at a point of the panel. */
export function slotAt(d: RobotData, panel: Panel, p: Point): Spot | null {
  for (const [row, n] of d.slots.entries())
    for (let slot = 0; slot < n; slot++)
      if (near(panel.slot({ row, slot }), p)) return { row, slot };
  return null;
}

/** The tool at a point of the panel ("" empties), or null. */
export const toolAt = (panel: Panel, p: Point): string | null =>
  panel.tools.find((t) => near(t, p))?.tool ?? null;
