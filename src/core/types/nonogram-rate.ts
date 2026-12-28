import { type Rating, rateBy } from "../rating.ts";
import { clues, levelProblem, type NonogramData } from "./nonogram-sim.ts";
import { solveLine } from "./nonogram-solve.ts";

// How hard a nonogram level is (Pixel), for the level editor. It solves the
// board as a person does, one line at a time and never by trying, and counts
// what that takes. No budget: each pass but the last settles a cell, so even
// 15x15 is a few hundred passes at the very most.

/** Points for each row and column, usually most of the score: more to look over. */
const LINE_POINTS = 2;
/** Points for each pass over the board: each one builds on the one before. */
const PASS_POINTS = 3;
/** Points by the share of lines that give no cell on the empty board. */
const START_POINTS = 4;
/**
 * Where medium and hard begin. Easy is 5x5 in 2 passes (3 when most lines
 * start), and 6x6 only when nearly all do; hard is about 10x10 in 6 passes.
 * So from 7x7 on nothing is easy, and 15x15 is always hard.
 */
const CUTS = [31, 60] as const;
/** The score of a board that has to be tried out: always hard. */
const TRY_SCORE = 100;

/**
 * An estimate of how hard the board is. "unrated" for invalid data and for
 * clues that line solving finds to contradict each other. Never throws.
 */
export function rate(data: unknown): Rating | "unrated" {
  if (levelProblem(data) !== undefined) return "unrated";
  const d = data as NonogramData;
  const { w, h } = d;
  const all = clues(d);
  // Each cell: -1 not known yet, 0 empty, 1 filled.
  let cells = new Array<number>(w * h).fill(-1);
  let passes = 0;
  let starts = 0;
  for (;;) {
    // Every line of a pass sees the board as the pass began, so the count does
    // not depend on the order of the lines.
    const next = cells.slice();
    let useful = 0;
    for (const [k, clue] of all.entries()) {
      const idx =
        k < h
          ? Array.from({ length: w }, (_, x) => k * w + x)
          : Array.from({ length: h }, (_, y) => y * w + (k - h));
      const line = idx.map((i) => cells[i] as number);
      const solved = solveLine(line, clue);
      if (solved === null) return "unrated";
      if (solved.some((v, j) => v !== line[j])) useful++;
      idx.forEach((i, j) => {
        if (solved[j] !== -1) next[i] = solved[j] as number;
      });
    }
    if (useful === 0) break;
    if (passes === 0) starts = useful;
    passes++;
    cells = next;
  }

  const open = cells.filter((v) => v === -1).length;
  if (open > 0) {
    // Never a single one: a row with an open cell has at least two.
    const reason = {
      en: "Going line by line leaves {open} cells open: they need trying out",
      vi: "Xét từng hàng, từng cột vẫn còn {open} ô chưa rõ: phải thử mới biết",
    };
    return rateBy(TRY_SCORE, CUTS, reason, { open });
  }
  const score =
    LINE_POINTS * (w + h) +
    PASS_POINTS * passes +
    START_POINTS * (1 - starts / (w + h));
  const reason = {
    en: "Size {w}×{h}. Passes to solve it line by line: {passes}.",
    vi: "Cỡ {w}×{h}. Số lượt xét từng hàng, từng cột để giải xong: {passes}.",
  };
  return rateBy(Math.round(score), CUTS, reason, { w, h, passes });
}
