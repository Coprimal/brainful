import {
  fixedOf,
  type Gear,
  type GearsData,
  gap,
  isTouching,
  refusal,
  run,
  sizesLeft,
} from "./gears-sim.ts";

// Every way to put gears on the pegs, for the solution, the hints and the
// level checks.

/**
 * Placements looked at before the search gives up. Six gears on ten pegs that
 * are never in each other's way make 56,236.
 */
const BUDGET = 60_000;
/** Two gears closer than this, or overlapping by less, look as if they touch. */
const CLEAR = 0.9;
/** So many ways to join motor and bell can each be followed by eye. */
const EASY_WAYS = 2;

type Placement = {
  on: number[];
  isWon: boolean;
  /** Won if the bells had no arrows. */
  isWonAnyWay: boolean;
  isJammed: boolean;
  /** Every bell turns, whichever way. */
  isJoined: boolean;
};
/** Every placement in which all gears fit, by `keyOf`, the won ones too. */
export type Study = Map<string, Placement>;

const keyOf = (on: readonly number[]): string => on.join("");
const emptyOf = (d: GearsData): number[] => d.pegs.map(() => 0);
const withPeg = (on: readonly number[], peg: number, r: number): number[] =>
  on.map((was, i) => (i === peg ? r : was));

function look(d: GearsData, on: number[]): Placement {
  const { ways, jams, isWon } = run(d, on);
  const sleepers = 1 + d.bells.length;
  const isJammed = jams.length > 0;
  const isJoined = ways.slice(1, sleepers).every((way) => way !== 0);
  const isCalm = ways
    .slice(sleepers, sleepers + d.still.length)
    .every((way) => way === 0);
  const isWonAnyWay = isJoined && isCalm && !isJammed;
  return { on, isWon, isWonAnyWay, isJammed, isJoined };
}

/** Null when there are more placements than the budget. */
export function study(d: GearsData): Study | null {
  const all: Study = new Map();
  // Peg by peg, so that each placement comes up once.
  const visit = (on: number[], peg: number): boolean => {
    if (peg === on.length) {
      all.set(keyOf(on), look(d, on));
      return all.size <= BUDGET;
    }
    return [0, ...new Set(sizesLeft(d, on))].every(
      (r) =>
        (r !== 0 && refusal(d, on, peg, r) !== null) ||
        visit(withPeg(on, peg, r), peg + 1),
    );
  };
  return visit(emptyOf(d), 0) ? all : null;
}

const winsOf = (all: Study): number[][] =>
  [...all.values()].filter((p) => p.isWon).map((p) => p.on);

/** A placement that wins, or null when none is found. */
export function solution(d: GearsData): number[] | null {
  const all = study(d);
  return (all && winsOf(all)[0]) ?? null;
}

/** Whether one placement only wins; "unknown" when the budget is spent. */
export function unique(
  d: GearsData,
): "unique" | "none" | "multiple" | "unknown" {
  const all = study(d);
  if (!all) return "unknown";
  const { length } = winsOf(all);
  return length === 0 ? "none" : length === 1 ? "unique" : "multiple";
}

/** Whether gears can jam at all; true when the budget is spent. */
export function canJam(d: GearsData): boolean {
  const all = study(d);
  return !all || [...all.values()].some((p) => p.isJammed);
}

/**
 * The ways to join the motor and every bell from which no gear can be left
 * out, whichever way the bells turn then.
 */
export const joins = (all: Study): number[][] =>
  [...all.values()]
    .filter(
      ({ on, isJoined }) =>
        isJoined &&
        on.every(
          (r, peg) => !r || !all.get(keyOf(withPeg(on, peg, 0)))?.isJoined,
        ),
    )
    .map((p) => p.on);

/** Whether it is easy: one bell, none asleep, few ways to join motor and bell. */
export function direct(d: GearsData): boolean {
  if (d.bells.length !== 1 || d.still.length > 0) return false;
  const all = study(d);
  return all !== null && joins(all).length <= EASY_WAYS;
}

const nameOf = ([x, y, r]: Gear) => `the gear of size ${r} at ${x},${y}`;

/** What can't be seen or used as it should, whatever the solution is. */
function unclear(d: GearsData): string | null {
  const sizes = [...new Set(d.tray)];
  const placed = d.pegs.map(([x, y], peg) =>
    sizes
      .filter((r) => !refusal(d, emptyOf(d), peg, r))
      .map((r): Gear => [x, y, r]),
  );
  const bare = placed.findIndex((gears) => gears.length === 0);
  if (bare >= 0)
    return `no gear of the tray fits on the peg at ${d.pegs[bare]}`;

  const fixed = fixedOf(d);
  const all = [...fixed, ...placed.flat()];
  /** Two gears of one size on pegs need two of them in the tray. */
  const canMeet = (a: Gear, b: Gear) =>
    a[2] !== b[2] ||
    fixed.includes(b) ||
    d.tray.filter((r) => r === a[2]).length > 1;
  for (const [i, a] of all.entries())
    for (const b of all.slice(0, i))
      if (canMeet(a, b) && !isTouching(a, b) && Math.abs(gap(a, b)) < CLEAR)
        return `${nameOf(b)} and ${nameOf(a)} nearly touch or barely overlap`;
  return null;
}

/** What makes a level unclear, the first thing found; null when it is fine. */
export function flaw(d: GearsData): string | null {
  const problem = unclear(d);
  if (problem) return problem;
  const all = study(d);
  const wins = all ? winsOf(all) : [];
  // `unique` tells that.
  if (!all || wins.length !== 1) return null;

  const [left] = sizesLeft(d, wins[0]);
  if (left) return `the solution leaves a gear of size ${left} in the tray`;
  if ([...all.values()].filter((p) => p.isWonAnyWay).length === 1)
    return "the arrows of the bells change nothing";
  // Over the budget: it can't be told, so the gear counts as needed.
  const idle = d.still.find(
    (gear) =>
      unique({ ...d, still: d.still.filter((o) => o !== gear) }) === "unique",
  );
  return idle
    ? `the sleeping gear at ${idle[0]},${idle[1]} changes nothing`
    : null;
}
