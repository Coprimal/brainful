import {
  beside,
  type Cell,
  check,
  type Line,
  type LinkData,
  pairAt,
  sameCell,
} from "../../../core/types/link-sim.ts";
import { solve } from "../../../core/types/link-solve.ts";

// The pure part of the link board: how the lines grow, cut each other and
// shrink, and the next hint. No DOM, no i18n.

/** A line per pair: no cells, or the cells from the dot it was drawn from. */
export type Lines = readonly Line[];

/** A line taken up. `fresh`: it was joined and taken by its far dot, so the
 * first step off it starts over from there. */
export type Held = { i: number; line: Line; fresh?: boolean };

export const noLines = (d: LinkData): Lines => d.pairs.map(() => []);

const indexIn = (line: Line, c: Cell) => line.findIndex((o) => sameCell(o, c));
const last = (line: Line) => line[line.length - 1] as Cell;

/** Whether the line runs from one dot of its pair to the other. */
export const joined = (d: LinkData, i: number, line: Line): boolean =>
  line.length > 1 && pairAt(d, last(line)) === i;

/** How many cells have no line. */
export const cellsLeft = (d: LinkData, lines: Lines): number =>
  d.w * d.h - lines.reduce((n, line) => n + line.length, 0);

/** Whether each pair is joined; there may still be cells left. */
export const allJoined = (d: LinkData, lines: Lines): boolean =>
  lines.every((line, i) => joined(d, i, line));

/** The line a press on cell c takes up: from a dot, or cut back to c. */
export function grab(d: LinkData, lines: Lines, c: Cell): Held | null {
  const on = lines.findIndex((line) => indexIn(line, c) >= 0);
  const line = lines[on];
  if (line) {
    const cut = line.slice(0, indexIn(line, c) + 1);
    return { i: on, line: cut, fresh: joined(d, on, cut) };
  }
  const i = pairAt(d, c);
  return i < 0 ? null : { i, line: [c] };
}

/** Whether the held line may step onto c, a cell beside its end: on the
 * board, not on the line, and no dot of another pair. */
function open(d: LinkData, { i, line }: Held, c: Cell): boolean {
  if (c[0] < 0 || c[1] < 0 || c[0] >= d.w || c[1] >= d.h) return false;
  const p = pairAt(d, c);
  return (p < 0 || p === i) && indexIn(line, c) < 0;
}

/** Whether the end may reach toward c: a step on, or back along the line. */
export function canStep(d: LinkData, held: Held, c: Cell): boolean {
  const { i, line, fresh } = held;
  const prev = line[line.length - 2];
  if (prev && sameCell(prev, c)) return true;
  if (joined(d, i, line) && !fresh) return false;
  return open(d, held, c);
}

/**
 * The held line after the finger reached cell c: one step on (round a corner
 * when c is diagonal to the end), or cut back when c is on the line. The same
 * object when c is out of reach.
 */
export function extend(d: LinkData, held: Held, c: Cell): Held {
  const { i, line } = held;
  const at = indexIn(line, c);
  if (at >= 0)
    return at === line.length - 1 ? held : { i, line: line.slice(0, at + 1) };
  const end = last(line);
  if (joined(d, i, line) && !held.fresh) return held;
  const from: Held = joined(d, i, line) ? { i, line: [end] } : held;
  if (!open(d, from, c)) return held;
  if (beside(end, c)) return { i, line: [...from.line, c] };
  if (Math.abs(end[0] - c[0]) !== 1 || Math.abs(end[1] - c[1]) !== 1)
    return held;
  // Straight on first, as the line was going.
  const before = from.line[from.line.length - 2];
  const corners: Cell[] = [
    [c[0], end[1]],
    [end[0], c[1]],
  ];
  if (before && before[0] === end[0]) corners.reverse();
  const corner = corners.find((o) => open(d, from, o));
  if (!corner) return held;
  // A corner on the other dot ends the line there.
  const next = [...from.line, corner];
  return { i, line: joined(d, i, next) ? next : [...next, c] };
}

/** The lines as they were at the start of a move, with the held one drawn:
 * a line it runs over is cut back to there. */
export const place = (base: Lines, { i, line }: Held): Lines =>
  base.map((other, j) => {
    if (j === i) return line;
    const k = other.findIndex((c) => indexIn(line, c) >= 0);
    if (k < 0) return other;
    return k > 1 ? other.slice(0, k) : [];
  });

/** The lines once the held one is let go: a dot on its own is no line, and a
 * dot only touched leaves the line drawn from the other dot as it was. */
export function release(base: Lines, held: Held): Lines {
  if (held.line.length > 1) return place(base, held);
  const old = base[held.i] ?? [];
  const same = old.length > 0 && sameCell(old[0] as Cell, last(held.line));
  return same ? base.map((line, j) => (j === held.i ? [] : line)) : base;
}

export const sameLines = (a: Lines, b: Lines): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** The submission's lines: each from its pair's `a`. */
export const pathsOf = (d: LinkData, lines: Lines): Line[] =>
  lines.map((line, i) => {
    const a = d.pairs[i]?.a;
    const from = line[0];
    return from && a && !sameCell(from, [a.x, a.y])
      ? [...line].reverse()
      : [...line];
  });

/** A submission's lines, only when the core rules accept them. */
export function reviewLines(d: LinkData, submission: unknown): Lines {
  const paths = (submission as { paths?: unknown } | null)?.paths;
  return check(d, paths).ok ? (paths as Line[]) : noLines(d);
}

// One search per level data object (the hint button may be pressed often).
const answers = new WeakMap<LinkData, Lines | null>();
function answerOf(d: LinkData): Lines | null {
  if (!answers.has(d)) answers.set(d, solve(d));
  return answers.get(d) ?? null;
}

/**
 * One hint: cuts back the first line that leaves the answer; when none does,
 * draws the shortest line still missing. Null when there is nothing to do.
 */
export function nextHint(
  d: LinkData,
  lines: Lines,
): { lines: Lines; i: number } | null {
  const answer = answerOf(d);
  if (!answer) return null;
  // The answer's line, from the dot the player's was drawn from.
  const right = answer.map((line, i) => {
    const from = lines[i]?.[0];
    return from && !sameCell(from, line[0] as Cell)
      ? [...line].reverse()
      : line;
  });
  const set = (i: number, line: Line) => ({
    lines: lines.map((old, j) => (j === i ? line : old)),
    i,
  });
  for (const [i, line] of lines.entries()) {
    const k = line.findIndex((c, n) => {
      const good = right[i]?.[n];
      return !good || !sameCell(good, c);
    });
    if (k >= 0) return set(i, k > 1 ? line.slice(0, k) : []);
  }
  const missing = right
    .map((line, i) => ({ line, i }))
    .filter(({ i }) => !joined(d, i, lines[i] ?? []))
    .sort((a, b) => a.line.length - b.line.length)[0];
  return missing ? set(missing.i, missing.line) : null;
}
