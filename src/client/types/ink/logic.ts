import {
  type Drop,
  type Paper,
  parsePaper,
  spread,
} from "../../../core/types/ink-sim.ts";

// The pure part of the Days Ago board: which drop lies where, undo, hints, and
// what the ink covers on each day. No DOM, no i18n.

/** The paper of a level, its drops in the order of the line: oldest first. */
export function paperOf(data: unknown): Paper | null {
  const paper = parsePaper(data);
  return paper && { ...paper, ages: [...paper.ages].sort((a, b) => b - a) };
}

/** The cell of each drop of `paper.ages`; null: not placed. */
export type Setup = readonly (number | null)[];
/** The setup now, and those before it for undo. */
export type Game = { setup: Setup; past: readonly Setup[] };

export const startOf = ({ ages }: Paper): Game => ({
  setup: ages.map(() => null),
  past: [],
});

/** One step to undo; the same setup is none. */
export const change = (game: Game, setup: Setup): Game =>
  setup.every((cell, k) => cell === game.setup[k])
    ? game
    : { setup, past: [...game.past, game.setup] };

export function undo(game: Game): Game {
  const setup = game.past.at(-1);
  return setup ? { setup, past: game.past.slice(0, -1) } : game;
}

const put = (setup: Setup, k: number, cell: number | null): Setup =>
  setup.map((was, i) => (i === k ? cell : was));

/** Without drop `k`. */
export const without = (setup: Setup, k: number): Setup => put(setup, k, null);

/** Why drop `k` can't fall on `cell`. Clean paper is no reason: the ink that
 * runs there shows what is wrong. */
export function whyNot(
  { cells }: Paper,
  setup: Setup,
  k: number,
  cell: number,
): "wall" | "taken" | null {
  if ((cells[cell] ?? "#") === "#") return "wall";
  const there = setup.indexOf(cell);
  return there >= 0 && there !== k ? "taken" : null;
}

/** With drop `k` on `cell`; the same setup when it can't fall there. */
export const placed = (
  paper: Paper,
  setup: Setup,
  k: number,
  cell: number,
): Setup => (whyNot(paper, setup, k, cell) ? setup : put(setup, k, cell));

/** The first drop from `from` on, round the end, that is not placed; with
 * `age` only one of that age. -1: none. */
export function nextOpen(
  { ages }: Paper,
  setup: Setup,
  from: number,
  age?: number,
): number {
  const all = setup.map((_, i) => (from + i) % setup.length);
  return (
    all.find(
      (k) => setup[k] === null && (age === undefined || ages[k] === age),
    ) ?? -1
  );
}

/** Which drop is chosen after a change: one just taken back, else the one
 * before while it is still to place, else the next. */
export function chosenAfter(
  paper: Paper,
  before: Setup,
  after: Setup,
  chosen: number,
): number {
  const back = after.findIndex((cell, k) => cell === null && before[k] != null);
  return back >= 0 ? back : nextOpen(paper, after, Math.max(0, chosen));
}

export const dropsOf = ({ ages }: Paper, setup: Setup): Drop[] =>
  setup.flatMap((cell, k) =>
    cell === null ? [] : [{ cell, age: ages[k] as number }],
  );

/** The ink of drop `k` as it was `ago` days before today. */
export function spotOf(
  paper: Paper,
  setup: Setup,
  k: number,
  ago: number,
): number[] {
  const cell = setup[k] ?? null;
  const age = paper.ages[k] ?? 0;
  return cell === null || age < ago ? [] : spread(paper, cell, age - ago);
}

/** Clean cells that have ink, and cells of today's ink that have none. */
export function inkOf(
  paper: Paper,
  setup: Setup,
  ago = 0,
): { covered: Set<number>; spill: number[]; missing: number[] } {
  const covered = new Set(
    setup.flatMap((_, k) => spotOf(paper, setup, k, ago)),
  );
  return {
    covered,
    spill: [...covered].filter((cell) => paper.cells[cell] === "."),
    missing: paper.cells.flatMap((c, cell) =>
      c === "o" && !covered.has(cell) ? [cell] : [],
    ),
  };
}

export type Hint = { kind: "place" | "move" | "take"; setup: Setup };

/**
 * One drop changed toward the solution, whose drops `order` lists in the order
 * to find them. A drop that lies wrong is moved first; when others lie on every
 * cell such drops could go to, one is taken back. Null: nothing to do.
 */
export function nextHint(
  paper: Paper,
  setup: Setup,
  order: readonly Drop[],
): Hint | null {
  const { ages } = paper;
  const isRight = (k: number) =>
    order.some((d) => d.cell === setup[k] && d.age === ages[k]);
  const wrong = setup.flatMap((cell, k) =>
    cell === null || isRight(k) ? [] : [k],
  );
  const free = order.filter(({ cell }) => !setup.includes(cell));
  for (const { cell, age } of free) {
    const k = wrong.find((k) => ages[k] === age);
    if (k !== undefined) return { kind: "move", setup: put(setup, k, cell) };
  }
  if (wrong[0] !== undefined)
    return { kind: "take", setup: without(setup, wrong[0]) };
  const [first] = free;
  if (!first) return null;
  const k = nextOpen(paper, setup, 0, first.age);
  return { kind: "place", setup: put(setup, k, first.cell) };
}

export type Submission = { drops: [x: number, y: number, age: number][] };

export const submissionOf = (paper: Paper, setup: Setup): Submission => ({
  drops: dropsOf(paper, setup).map(({ cell, age }) => [
    cell % paper.w,
    Math.floor(cell / paper.w),
    age,
  ]),
});

/** The setup of a saved play, whatever the order of its drops. */
export function reviewSetup(paper: Paper, submission: unknown): Setup {
  const list = (submission as Partial<Submission> | null)?.drops;
  const drops = Array.isArray(list) ? [...list] : [];
  return paper.ages.map((age) => {
    const i = drops.findIndex((d) => d[2] === age);
    const [drop] = i < 0 ? [] : drops.splice(i, 1);
    return drop ? drop[1] * paper.w + drop[0] : null;
  });
}
