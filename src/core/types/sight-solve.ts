import {
  endsOf,
  flip,
  levelProblem,
  NONE,
  type SightData,
  seen,
  shapesOf,
} from "./sight-sim.ts";

// The search of a sight level: row by row over the ways to fill a row that
// agree with its two views; and the same looks at one line at a time that a
// player takes, to tell how hard a level is.

const BUDGET = 50_000;

/** Every way to put each of `shapes` once into a line of `n` cells. */
function placements(n: number, shapes: readonly string[]): string[] {
  let out = [NONE.repeat(n)];
  for (const s of shapes)
    out = out.flatMap((line) =>
      [...line].flatMap((c, i) =>
        c === NONE ? [line.slice(0, i) + s + line.slice(i + 1)] : [],
      ),
    );
  return out;
}

/** The ways to fill each line (rows, then columns) that agree with its views. */
function waysOf(d: SightData): string[][] {
  const all = placements(d.n, shapesOf(d));
  return endsOf(d).map(([first, last]) =>
    all.filter(
      (l) =>
        (first === NONE || first === seen(l)) &&
        (last === NONE || last === seen(flip(l))),
    ),
  );
}

type Search = {
  found: string[][];
  spent: boolean;
  /** Rows tried. */
  steps: number;
};

export function search(d: SightData, limit: number): Search {
  const { n } = d;
  const ways = waysOf(d);
  const found: string[][] = [];
  let steps = 0;
  /** `cols`: the ways each column can still go. */
  const go = (rows: string[], cols: string[][]): void => {
    const y = rows.length;
    if (y === n) {
      found.push(rows);
      return;
    }
    const given = d.givens?.[y] ?? "";
    for (const row of ways[y] ?? []) {
      if (found.length >= limit || steps > BUDGET) return;
      steps++;
      if ([...given].some((c, x) => c !== NONE && c !== row[x])) continue;
      const next = cols.map((c, x) => c.filter((l) => l[y] === row[x]));
      if (next.every((c) => c.length > 0)) go([...rows, row], next);
    }
  };
  go([], ways.slice(n));
  return { found, spent: steps > BUDGET, steps };
}

/** The board of a level, or null when there is none or the search gives up. */
export function solve(data: unknown): string[] | null {
  if (levelProblem(data)) return null;
  return search(data as SightData, 1).found[0] ?? null;
}

export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const { found, spent } = search(data as SightData, 2);
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/** What each cell can still be, row by row: "." empty, "a" to "c" a shape. */
export type Options = string[][];

const turn = (o: Options): Options =>
  o.map((_, x) => o.map((row) => row[x] ?? ""));

/** What a look at each line alone leaves of its cells' options. */
const look = (ways: readonly string[][], lines: Options): Options =>
  lines.map((cells, i) => {
    const fit = (ways[i] ?? []).filter((l) =>
      [...l].every((c, k) => cells[k]?.includes(c)),
    );
    return cells.map((o, k) =>
      [...o].filter((c) => fit.some((l) => l[k] === c)).join(""),
    );
  });

/** A look at every row, and one at every column. */
export function looks(d: SightData, options: Options): [Options, Options] {
  const ways = waysOf(d);
  return [look(ways, options), turn(look(ways.slice(d.n), turn(options)))];
}

/** Looks at one line at a time, as long as one of them settles a cell. */
export function deduce(d: SightData, start: Options): Options {
  let options = start;
  for (;;) {
    const [byRow, byCol] = looks(d, options);
    const next = options.map((row, y) =>
      row.map((o, x) => {
        const r = byRow[y]?.[x] ?? "";
        const c = byCol[y]?.[x] ?? "";
        return r.length === 1 ? r : c.length === 1 ? c : o;
      }),
    );
    if (next.join() === options.join()) return options;
    options = next;
  }
}

/** Nothing known but the givens. */
export function openOptions(d: SightData): Options {
  const any = NONE + shapesOf(d).join("");
  return Array.from({ length: d.n }, (_, y) =>
    Array.from({ length: d.n }, (_, x) => {
      const given = d.givens?.[y]?.[x] ?? NONE;
      return given === NONE ? any : given;
    }),
  );
}

export const settled = (options: Options) =>
  options.every((r) => r.every((o) => o.length === 1));

/** An easy board: two shapes on at most 4x4, a handful of them to place. */
const EASY_SIZE = 4;
const EASY_SHAPES = 2;
const EASY_LEFT = 4;

/** Whether a small board fills up from looks at one line at a time, each
 * settling a cell for good, with nothing to keep in mind. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as SightData;
  if (d.n > EASY_SIZE || d.shapes > EASY_SHAPES) return false;
  const given = (d.givens ?? []).join("").replaceAll(NONE, "").length;
  if (d.n * d.shapes - given > EASY_LEFT) return false;
  return settled(deduce(d, openOptions(d)));
}
