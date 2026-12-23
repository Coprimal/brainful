import {
  areaOf,
  around,
  countsOf,
  levelProblem,
  type MinesData,
  mineCells,
  widthOf,
} from "./mines-sim.ts";

// The steps of a careful player, always the simplest that gives something:
// one number alone; two numbers, where the closed cells of one lie within
// those of the other; every way to lay the mines. They tell whether a level
// goes without a guess, how hard it is, and what a hint may say.

const BUDGET = 200_000;

/** What is known of each cell (row-major): a mine, open (no mine), or not yet.
 * Only an open cell shows its number. */
export type Known = readonly (boolean | null)[];

/** 1: one number; 2: two numbers; 3: every way to lay the mines; 4: the same
 * with the number of mines in the level. */
export type Step = 1 | 2 | 3 | 4;

/** Cells proven at once, all mines or all safe, and the open numbers that
 * prove them. */
export type Proof = {
  step: Step;
  mine: boolean;
  cells: number[];
  by: number[];
};

/** An open number: its cells not known yet, and the mines among them. */
type Clue = { i: number; cells: number[]; left: number };

function numbersAt(d: MinesData, known: Known): Clue[] {
  const counts = countsOf(d);
  const w = widthOf(d);
  return known.flatMap((k, i) => {
    if (k !== false) return [];
    const near = around(w, d.rows.length, i);
    const cells = near.filter((j) => known[j] === null);
    if (cells.length === 0) return [];
    const have = near.filter((j) => known[j]).length;
    return [{ i, cells, left: (counts[i] ?? 0) - have }];
  });
}

/** All `cells` safe or all mines when `left` of them are; else nothing. */
function allOf(step: Step, cells: number[], left: number, by: number[]) {
  if (cells.length === 0 || (left !== 0 && left !== cells.length)) return [];
  return [{ step, mine: left > 0, cells, by }];
}

const byOne = (numbers: readonly Clue[]): Proof[] =>
  numbers.flatMap((n) => allOf(1, n.cells, n.left, [n.i]));

const byTwo = (numbers: readonly Clue[]): Proof[] =>
  numbers.flatMap((a) =>
    numbers.flatMap((b) => {
      if (a === b || !a.cells.every((c) => b.cells.includes(c))) return [];
      const rest = b.cells.filter((c) => !a.cells.includes(c));
      return allOf(2, rest, b.left - a.left, [a.i, b.i]);
    }),
  );

/** Closed cells that share numbers, with every way to lay mines on them:
 * per number of mines laid, which cells can be a mine and which can be safe. */
type Group = {
  cells: number[];
  by: number[];
  ways: Map<number, { mine: boolean[]; safe: boolean[] }>;
};

type Meter = { steps: number };

function groupsOf(numbers: readonly Clue[], meter: Meter): Group[] | null {
  const out: Group[] = [];
  const rest = new Set(numbers);
  for (const first of rest) {
    rest.delete(first);
    const mine = [first];
    const cells = new Set<number>();
    for (const n of mine) {
      for (const c of n.cells) cells.add(c);
      for (const m of rest)
        if (m.cells.some((c) => cells.has(c))) {
          rest.delete(m);
          mine.push(m);
        }
    }
    const group = { cells: [...cells], by: mine.map((n) => n.i) };
    const ways = waysOf(group.cells, mine, meter);
    if (!ways) return null;
    out.push({ ...group, ways });
  }
  return out;
}

function waysOf(
  cells: readonly number[],
  numbers: readonly Clue[],
  meter: Meter,
): Group["ways"] | null {
  const at = numbers.map((n) => ({ need: n.left, open: n.cells.length }));
  const of = cells.map((c) =>
    numbers.flatMap((n, k) => (n.cells.includes(c) ? [k] : [])),
  );
  const laid: boolean[] = [];
  const ways: Group["ways"] = new Map();
  const go = (k: number, mines: number): boolean => {
    if (++meter.steps > BUDGET) return false;
    if (k === cells.length) {
      const way = ways.get(mines) ?? {
        mine: cells.map(() => false),
        safe: cells.map(() => false),
      };
      laid.forEach((on, j) => {
        way[on ? "mine" : "safe"][j] = true;
      });
      ways.set(mines, way);
      return true;
    }
    for (const on of [true, false]) {
      const touched = (of[k] ?? []).map((j) => at[j]).filter((n) => !!n);
      for (const n of touched) {
        n.open--;
        if (on) n.need--;
      }
      laid[k] = on;
      const fits = touched.every((n) => n.need >= 0 && n.need <= n.open);
      const enough = !fits || go(k + 1, mines + (on ? 1 : 0));
      for (const n of touched) {
        n.open++;
        if (on) n.need++;
      }
      if (!enough) return false;
    }
    return true;
  };
  return go(0, 0) ? ways : null;
}

/** Every proof from all the ways to lay the mines; null when it gives up. */
function byAll(d: MinesData, known: Known, meter: Meter): Proof[] | null {
  const groups = groupsOf(numbersAt(d, known), meter);
  if (!groups) return null;
  const out: Proof[] = [];
  const prove = (step: Step, g: Group, fits: (mines: number) => boolean) => {
    const ways = [...g.ways].flatMap(([n, way]) => (fits(n) ? [way] : []));
    for (const mine of [false, true]) {
      const cells = g.cells.filter(
        (_, j) => !ways.some((way) => way[mine ? "safe" : "mine"][j]),
      );
      if (ways.length > 0 && cells.length > 0)
        out.push({ step, mine, cells, by: g.by });
    }
  };
  for (const g of groups) prove(3, g, () => true);
  if (out.length > 0) return out;

  // The mines of the level, less those known, less those of the groups, lie
  // on the cells that no number touches.
  const left = mineCells(d).length - known.filter((k) => k).length;
  const touched = new Set(groups.flatMap((g) => g.cells));
  const far = known.flatMap((k, i) =>
    k === null && !touched.has(i) ? [i] : [],
  );
  const sums = (of: readonly Group[]) => {
    let all = [0];
    for (const g of of)
      all = [
        ...new Set(all.flatMap((a) => [...g.ways.keys()].map((n) => a + n))),
      ];
    return all;
  };
  const fits = (n: number) => n <= left && left - n <= far.length;
  for (const g of groups) {
    const others = sums(groups.filter((o) => o !== g));
    prove(4, g, (n) => others.some((o) => fits(o + n)));
  }
  const onFar = sums(groups)
    .filter(fits)
    .map((n) => left - n);
  if (onFar.every((n) => n === onFar[0]))
    out.push(...allOf(4, far, onFar[0] ?? -1, []));
  return out;
}

/** The proofs of the simplest step that gives any; none when only a guess is
 * left, null when the search gives up. */
export function proofs(
  d: MinesData,
  known: Known,
  meter: Meter = { steps: 0 },
): Proof[] | null {
  const numbers = numbersAt(d, known);
  const one = byOne(numbers);
  if (one.length > 0) return one;
  const two = byTwo(numbers);
  return two.length > 0 ? two : byAll(d, known, meter);
}

/** Few numbers that prove cell `c` by step 3 alone: dropping any of them
 * would leave it open. */
function because(d: MinesData, known: Known, p: Proof, c: number): number[] {
  const all = numbersAt(d, known).filter((n) => p.by.includes(n.i));
  const holds = (numbers: readonly Clue[]) =>
    groupsOf(numbers, { steps: 0 })?.some((g) => {
      const j = g.cells.indexOf(c);
      return (
        j >= 0 &&
        ![...g.ways.values()].some((w) => w[p.mine ? "safe" : "mine"][j])
      );
    });
  let kept = all;
  for (const n of all) {
    const fewer = kept.filter((k) => k !== n);
    if (holds(fewer)) kept = fewer;
  }
  return kept.map((n) => n.i);
}

/** One cell to open or flag next by the simplest step, a safe one first, with
 * the numbers that tell; null when only a guess is left. */
export function nextProof(d: MinesData, known: Known): Proof | null {
  const found = proofs(d, known) ?? [];
  const p = found.find((f) => !f.mine) ?? found[0];
  const c = p?.cells[0];
  if (!p || c === undefined) return null;
  const by = p.step === 3 ? because(d, known, p, c) : p.by;
  return { ...p, cells: [c], by };
}

/** What the board shows once these cells are open. */
export function opened(d: MinesData, known: Known, cells: number[]): Known {
  const next = [...known];
  for (const c of cells) for (const i of areaOf(d, c)) next[i] = false;
  return next;
}

export const startKnown = (d: MinesData): Known =>
  opened(
    d,
    [...d.rows.join("")].map(() => null),
    [d.start],
  );

/** A careful player's way through a level: how often each step was needed. */
export type Climb = {
  end: "solved" | "guess" | "unknown";
  /** Rounds of step 1, 2, 3 and 4. */
  rounds: [number, number, number, number];
  /** The search's steps. */
  steps: number;
};

export function climb(d: MinesData): Climb {
  const meter = { steps: 0 };
  const rounds: Climb["rounds"] = [0, 0, 0, 0];
  let known = startKnown(d);
  const safe = known.length - mineCells(d).length;
  while (known.filter((k) => k === false).length < safe) {
    const found = proofs(d, known, meter);
    const step = found?.[0]?.step;
    if (!found || !step)
      return { end: found ? "guess" : "unknown", rounds, steps: meter.steps };
    rounds[step - 1] = (rounds[step - 1] ?? 0) + 1;
    const mines = found.flatMap((p) => (p.mine ? p.cells : []));
    known = opened(
      d,
      known.map((k, i) => (mines.includes(i) ? true : k)),
      found.flatMap((p) => (p.mine ? [] : p.cells)),
    );
  }
  return { end: "solved", rounds, steps: meter.steps };
}

/** Here: whether the level goes from its opening to the end without a guess. */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const { end } = climb(data as MinesData);
  return end === "solved" ? "unique" : end === "guess" ? "multiple" : end;
}

/** The most safe cells an easy level leaves to open. */
const EASY_CLOSED = 12;

/** Easy: few cells to open, each settled by one number alone. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as MinesData;
  const left = startKnown(d).filter((k) => k === null).length;
  const { end, rounds } = climb(d);
  return (
    left - mineCells(d).length <= EASY_CLOSED &&
    end === "solved" &&
    rounds[1] + rounds[2] + rounds[3] === 0
  );
}
