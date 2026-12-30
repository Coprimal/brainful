// The puzzle types that a program can make levels of, for
// `pnpm levels:generate`.
import type { Generator } from "../level-generator.ts";
import { makeSequence } from "./sequence.ts";
import { sink } from "./sink.ts";
import { slide } from "./slide.ts";
import { sudoku6 } from "./sudoku6.ts";

/**
 * A maker per type, called once for each batch: a generator may remember what
 * it has made, and must not take that into the next batch.
 */
export const generators: Readonly<Record<string, () => Generator>> = {
  sequence: makeSequence,
  sink: () => ({ ...sink }),
  slide: () => ({ ...slide }),
  sudoku6: () => ({ ...sudoku6 }),
};
