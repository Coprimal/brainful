import {
  type Hop,
  isFree,
  type Run,
  run,
  type Springs,
  type Yard,
} from "../../../core/types/bounce-sim.ts";
import { fewest, isLegal, shared } from "../../../core/types/bounce-solve.ts";
import { type Dir, target } from "../../board/steps.ts";

// The pure part of the Bounce board: placing springs, hints, and what the drawn
// way still says after a change. No DOM, no i18n.

export type Placed = { cell: number; dir: Dir };
/** The springs in the order they were last touched. */
export type Setup = readonly Placed[];

const ROUND: readonly Dir[] = ["U", "R", "D", "L"];
/** A quarter turn, clockwise from above. */
const turned = (dir: Dir): Dir =>
  ROUND[(ROUND.indexOf(dir) + 1) % ROUND.length] as Dir;

export const springsOf = (setup: Setup): Springs =>
  new Map(setup.map(({ cell, dir }) => [cell, dir]));

export const runOf = (yard: Yard, setup: Setup): Run =>
  run(yard, springsOf(setup));

/** The first way, from that of the ball at the start, that stays on the board. */
function firstDir(yard: Yard, cell: number): Dir {
  const from = ROUND.indexOf(yard.throw);
  const ways = ROUND.map((_, i) => ROUND[(from + i) % ROUND.length] as Dir);
  return (
    ways.find((dir) => target(yard.w, yard.h, cell, dir) >= 0) ?? yard.throw
  );
}

/**
 * A tap on a cell: a spring there turns, a free cell gets one. When none is
 * left the last one touched goes there, as it stands. The same setup back:
 * nothing can stand there.
 */
export function tapped(yard: Yard, setup: Setup, cell: number): Setup {
  const here = setup.find((s) => s.cell === cell);
  const others = setup.filter((s) => s !== here);
  if (here) return [...others, { cell, dir: turned(here.dir) }];
  if (!isFree(yard, cell)) return setup;
  const last = setup.at(-1);
  if (setup.length < yard.springs || !last)
    return [...setup, { cell, dir: firstDir(yard, cell) }];
  return [...setup.slice(0, -1), { cell, dir: last.dir }];
}

/** Without the spring on `cell`. */
export const without = (setup: Setup, cell: number): Setup =>
  setup.some((s) => s.cell === cell)
    ? setup.filter((s) => s.cell !== cell)
    : setup;

const isSame = (a: Hop, b: Hop | undefined) =>
  a.from === b?.from && a.to === b.to && a.dir === b.dir && a.peak === b.peak;

/** The leaps drawn before that the ball would still make, up to the change. */
export function stillTrue(drawn: readonly Hop[], now: Run): Hop[] {
  const i = drawn.findIndex((hop, n) => !isSame(hop, now.hops[n]));
  return now.hops.slice(0, i < 0 ? drawn.length : i);
}

/** What is drawn before a run, or of one: the first leap never changes. */
export const drawnHops = (drawn: readonly Hop[], now: Run): readonly Hop[] =>
  drawn.length > 0 ? drawn : now.hops.slice(0, 1);

export type Hint = { setup: Setup; cell: number };

/**
 * One spring set right, the first on the ball's way that is not, toward the
 * solution nearest to this setup; null when nothing is wrong or none is known.
 */
export function nextHint(yard: Yard, setup: Setup): Hint | null {
  if (runOf(yard, setup).end === "in") return null;
  const now = springsOf(setup);
  const [goal] = fewest(yard).sort(
    (a, b) =>
      shared(b.springs, now) - shared(a.springs, now) ||
      a.run.hops.length - b.run.hops.length,
  );
  if (!goal) return null;
  const isWrong = ({ cell }: Placed) => !goal.springs.has(cell);
  for (const { to: cell } of goal.run.hops) {
    const dir = goal.springs.get(cell);
    if (!dir || now.get(cell) === dir) continue;
    let rest = without(setup, cell);
    // All in use: one that belongs nowhere comes here.
    if (rest.length === yard.springs) {
      const spare = rest.find(isWrong);
      rest = rest.filter((s) => s !== spare);
    }
    return { setup: [...rest, { cell, dir }], cell };
  }
  // Only a spring too many is left to be wrong.
  const spare = setup.find(isWrong);
  return spare ? { setup: without(setup, spare.cell), cell: spare.cell } : null;
}

export type Submission = { springs: [number, number, Dir][] };

export const submissionOf = ({ w }: Yard, setup: Setup): Submission => ({
  springs: setup.map(({ cell, dir }) => [cell % w, Math.floor(cell / w), dir]),
});

/** The setup of a saved play; [] when it does not fit the level. */
export function reviewSetup(yard: Yard, submission: unknown): Setup {
  const list = (submission as Partial<Submission> | null)?.springs;
  if (!Array.isArray(list)) return [];
  const setup = list.flatMap((s): Placed[] => {
    if (!Array.isArray(s)) return [];
    const [x, y, dir] = s as Submission["springs"][number];
    return ROUND.includes(dir) && x < yard.w
      ? [{ cell: y * yard.w + x, dir }]
      : [];
  });
  return isLegal(yard, springsOf(setup)) ? setup : [];
}
