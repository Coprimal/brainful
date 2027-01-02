// Makes boards of Gears from a solution: a chain of gears from the motor to
// each bell takes every gear of the tray, and pegs lie under it. False pegs
// beside it make other ways, and a sleeping gear closes those that would win as
// well. How hard a board is comes from its size and from those other ways.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  fixedOf,
  type Gear,
  type GearsData,
  gap,
  gearsOf,
  HEIGHT,
  isTouching,
  MAX_RADIUS,
  type Way,
  WIDTH,
} from "../../src/core/types/gears-sim.ts";
import {
  direct,
  flaw,
  joins,
  type Study,
  study,
} from "../../src/core/types/gears-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

type Shape = {
  tray: number;
  pegs: Range;
  bells: number;
  /** Sleeping gears. */
  still: number;
  /** Ways to join the motor and the bells, the right one too. */
  ways: Range;
  /** The fewest of them that take the whole tray, as the solution does. */
  whole: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { tray: 3, pegs: [4, 5], bells: 1, still: 0, ways: [2, 2], whole: 1 },
  medium: {
    tray: 4,
    pegs: [7, 7],
    bells: 1,
    still: 1,
    ways: [3, 9_999],
    whole: 2,
  },
  hard: {
    tray: 6,
    pegs: [9, 10],
    bells: 2,
    still: 1,
    ways: [4, 9_999],
    whole: 1,
  },
};

const PROMPTS = {
  easy: "Put the gears on the pegs so that the bell turns the way its arrow points.",
  medium:
    "Put the gears on the pegs so that the bell turns the way its arrow points. Let the sleeping gear sleep.",
  hard: "Put the gears on the pegs so that both bells turn the way their arrows point. Let the sleeping gear sleep.",
};

/** Two gears that do not touch stay this far apart, as `flaw` asks. */
const CLEAR = 0.9;
/** As the rules ask of two pegs. */
const PEG_GAP = 3;
/** The sizes of a gear. */
const RADII = [2, 3, 4];
/** The rules allow no lower board. */
const LEAST_HEIGHT = 12;
/** False pegs and places of the sleeping gear tried around one solution. */
const PEG_TRIES = 80;
const SECOND_TRIES = 10;
const SLEEPER_TRIES = 10;
/** How far the bells may be from the motor, as a share of the chains. */
const STRAIGHT = 0.6;
/** Solutions planted in one try: few have room for false pegs. */
const PLANS = 120;
/** At least half of the medium boards have so many ways, the right one too. */
const MANY_WAYS = 5;
/** Answers look alike when their gears are no farther apart than this, */
const NEAR_GEARS = 1.5;
/** and their motors and bells no farther than this. */
const NEAR_ENDS = 2.5;
/** Places tried for one gear of the chain. */
const PLACES = 30;

type Point = readonly [x: number, y: number];

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** Whether a gear of any size stays inside the board there. */
const isOnBoard = ([x, y]: Point): boolean =>
  x > MAX_RADIUS &&
  x < WIDTH - MAX_RADIUS &&
  y > MAX_RADIUS &&
  y < HEIGHT - MAX_RADIUS;

const POINTS: readonly Point[] = Array.from(
  { length: WIDTH * HEIGHT },
  (_, i): Point => [i % WIDTH, Math.floor(i / WIDTH)],
).filter(isOnBoard);

/** What leaves one end of a chain near another one. */
const SHIFTS: readonly Point[] = Array.from(
  { length: 25 },
  (_, i): Point => [(i % 5) - 2, Math.floor(i / 5) - 2],
).filter(([x, y]) => x * x + y * y <= NEAR_ENDS ** 2);

/** From the middle of a gear to those that touch it, by the sum of the radii. */
const TOUCHING: readonly (readonly Point[])[] = Array.from(
  { length: 2 * MAX_RADIUS + 1 },
  (_, sum) =>
    Array.from(
      { length: (2 * sum + 1) ** 2 },
      (_, i): Point => [
        (i % (2 * sum + 1)) - sum,
        Math.floor(i / (2 * sum + 1)) - sum,
      ],
    ).filter(([x, y]) => isTouching([0, 0, sum], [x, y, 0])),
);

const isFar = (a: Gear, b: Gear): boolean => gap(a, b) >= CLEAR;
/** Whether it can be seen that two gears touch or do not. */
const isPlain = (a: Gear, b: Gear): boolean =>
  isTouching(a, b) || Math.abs(gap(a, b)) >= CLEAR;

/** The motor, the gears between it and the bells, and the bells. */
type Plan = { motor: Gear; gears: Gear[]; bells: Gear[] };

/** The gears of a solution, each touching only the one before it; or null. */
function planted(
  next: () => number,
  tray: readonly number[],
  bells: number,
): Plan | null {
  const motor: Gear = [...pick(next, POINTS), pick(next, RADII)];
  const plan: Plan = { motor, gears: [], bells: [] };
  const place = (from: Gear, r: number): Gear | null => {
    const others = [motor, ...plan.gears, ...plan.bells].filter(
      (gear) => gear !== from,
    );
    const offsets = TOUCHING[from[2] + r];
    for (let n = 0; n < PLACES; n++) {
      const [dx, dy] = pick(next, offsets);
      const gear: Gear = [from[0] + dx, from[1] + dy, r];
      if (
        isOnBoard([gear[0], gear[1]]) &&
        others.every((other) => isFar(gear, other))
      )
        return gear;
    }
    return null;
  };
  // Of two bells the second one's chain starts anywhere on the first.
  const first = bells === 1 ? tray.length : between(next, [2, tray.length - 1]);
  for (const sizes of [tray.slice(0, first), tray.slice(first)].slice(
    0,
    bells,
  )) {
    let last =
      plan.gears.length === 0 ? motor : pick(next, [motor, ...plan.gears]);
    for (const r of sizes) {
      const gear = place(last, r);
      if (!gear) return null;
      plan.gears.push(gear);
      last = gear;
    }
    const bell = place(last, pick(next, RADII));
    if (!bell) return null;
    plan.bells.push(bell);
  }
  // A chain that goes straight leaves no other way that is as short.
  const reach = plan.bells.reduce((sum, bell) => sum + gap(motor, bell), 0);
  const length = plan.gears.reduce((sum, [, , r]) => sum + 2 * r, 0);
  return reach <= STRAIGHT * length ? plan : null;
}

/** The plan's board without false pegs, and the gears that win there. */
function dataOf({ motor, gears, bells }: Plan, way: Way): GearsData {
  const bare: GearsData = {
    motor: [...motor, way],
    bells: [],
    still: [],
    pegs: gears.map(([x, y]) => [x, y]),
    tray: gears.map(([, , r]) => r).sort(),
  };
  // Turned from gear to gear, each chain on from where it leaves another.
  const ways = new Map<Gear, Way>([[motor, way]]);
  const wayOf = (gear: Gear): Way => {
    const driver = [...ways.keys()].find((other) => isTouching(other, gear));
    return driver && ways.get(driver) === 1 ? -1 : 1;
  };
  for (const gear of gears) ways.set(gear, wayOf(gear));
  return { ...bare, bells: bells.map((bell) => [...bell, wayOf(bell)]) };
}

/** The gears of the tray that fit on a place while the board is empty. */
function fitting(d: GearsData, [x, y]: Point): Gear[] {
  const fixed = fixedOf(d);
  return [...new Set(d.tray)]
    .map((r): Gear => [x, y, r])
    .filter((gear) =>
      fixed.every((f) => gap(f, gear) >= 0 || isTouching(f, gear)),
    );
}

/** All gears that fit on the pegs. */
const gearsOn = (d: GearsData): Gear[] =>
  d.pegs.flatMap((peg) => fitting(d, peg));

/** Whether nothing is unclear around one more peg there; `others`: `gearsOn`. */
function canBePeg(d: GearsData, others: readonly Gear[], at: Point): boolean {
  const point: Gear = [...at, 0];
  if (d.pegs.some((peg) => gap([...peg, 0], point) < PEG_GAP)) return false;
  const fixed = fixedOf(d);
  if (fixed.some((gear) => gap(gear, point) <= 0)) return false;
  const gears = fitting(d, at);
  /** A size that the tray has once is never on two pegs. */
  const isSingle = (r: number) => d.tray.filter((o) => o === r).length === 1;
  return (
    gears.length > 0 &&
    gears.every(
      (gear) =>
        fixed.every((other) => isPlain(gear, other)) &&
        others.every(
          (other) =>
            isPlain(gear, other) || (gear[2] === other[2] && isSingle(gear[2])),
        ),
    )
  );
}

/** How many of the ways take every gear of the tray. */
const wholeOf = (d: GearsData, ways: readonly number[][]): number =>
  ways.filter((on) => on.filter((r) => r > 0).length === d.tray.length).length;

const winsOf = (all: Study): number[][] =>
  [...all.values()].filter(({ isWon }) => isWon).map(({ on }) => on);

/**
 * Sleeping gears that leave one of the winning placements, which takes the
 * whole tray: one more gear on the board never makes a new one. Nothing is
 * unclear around them, and they are in no other gear's way: they close a way by
 * being touched.
 */
function sleepers(d: GearsData, all: Study): Gear[] {
  const fixed = fixedOf(d);
  const pegs = gearsOn(d);
  const wins = winsOf(all).map((on) => ({
    gears: gearsOf(d, on),
    isWhole: on.filter((r) => r > 0).length === d.tray.length,
  }));
  return POINTS.flatMap(([x, y]) => RADII.map((r): Gear => [x, y, r])).filter(
    (gear) => {
      if (
        fixed.some((other) => !isFar(gear, other)) ||
        d.pegs.some((peg) => gap([...peg, 0], gear) <= 0) ||
        pegs.some((other) => !isTouching(gear, other) && !isFar(gear, other))
      )
        return false;
      const left = wins.filter(
        ({ gears }) => !gears.some((other) => isTouching(other, gear)),
      );
      return left.length === 1 && left[0].isWhole;
    },
  );
}

/** The board in the middle of its width, and no higher than it has to be. */
function trimmed(d: GearsData): GearsData {
  const most = Math.max(...d.tray);
  const all = [...fixedOf(d), ...d.pegs.map(([x, y]): Gear => [x, y, most])];
  const [left, right, top, bottom] = [
    Math.min(...all.map(([x, , r]) => x - r)),
    Math.max(...all.map(([x, , r]) => x + r)),
    Math.min(...all.map(([, y, r]) => y - r)),
    Math.max(...all.map(([, y, r]) => y + r)),
  ];
  const dx = Math.round((WIDTH - left - right) / 2);
  const dy = 1 - top;
  const height = Math.max(LEAST_HEIGHT, bottom + dy + 1);
  return {
    ...(height < HEIGHT && { height }),
    motor: [d.motor[0] + dx, d.motor[1] + dy, d.motor[2], d.motor[3]],
    bells: d.bells.map(([x, y, r, way]) => [x + dx, y + dy, r, way]),
    still: d.still.map(([x, y, r]) => [x + dx, y + dy, r]),
    pegs: d.pegs
      .map(([x, y]): [number, number] => [x + dx, y + dy])
      .sort(([ax, ay], [bx, by]) => ay - by || ax - bx),
    tray: d.tray,
  };
}

/**
 * The pegs on some chain of gears from the motor to a bell, each gear touching
 * only the one before it: a first look, cheaper than all placements.
 */
function pegsOnChains(d: GearsData): Set<number> {
  const found = new Set<number>();
  const bells = d.bells.map(([x, y, r]): Gear => [x, y, r]);
  const fits = d.pegs.map((at) => fitting(d, at));
  /** `on` and `used`: the pegs of the chain and the radii of their gears. */
  const visit = (
    chain: readonly Gear[],
    on: readonly number[],
    used: readonly number[],
  ) => {
    const last = chain[chain.length - 1];
    const before = chain.slice(0, -1);
    const isNext = (gear: Gear) =>
      isTouching(last, gear) && before.every((other) => gap(other, gear) > 0);
    const isFree = (gear: Gear) =>
      isNext(gear) && !before.some((other) => isTouching(other, gear));
    for (const bell of bells) {
      if (chain.includes(bell) || !isNext(bell)) continue;
      for (const peg of on) found.add(peg);
      visit([...chain, bell], on, used);
    }
    for (const [peg, gears] of fits.entries()) {
      if (on.includes(peg)) continue;
      for (const gear of gears) {
        if (!isFree(gear)) continue;
        const isSame = (r: number) => r === gear[2];
        if (used.filter(isSame).length < d.tray.filter(isSame).length)
          visit([...chain, gear], [...on, peg], [...used, gear[2]]);
      }
    }
  };
  const [x, y, r] = d.motor;
  visit([[x, y, r]], [], []);
  return found;
}

/** The board with a peg more, from which a gear can touch one of `from`. */
function withPeg(
  next: () => number,
  d: GearsData,
  others: readonly Gear[],
  from: readonly Gear[],
): GearsData | null {
  const [x, y, r] = pick(next, from);
  const [dx, dy] = pick(next, TOUCHING[r + pick(next, d.tray)]);
  const at: Point = [x + dx, y + dy];
  return isOnBoard(at) && canBePeg(d, others, at)
    ? { ...d, pegs: [...d.pegs, [...at]] }
    : null;
}

/**
 * The board with false pegs, one or two at a time, each of them on some way
 * from the motor to the bells.
 */
function withFalsePegs(
  next: () => number,
  plan: GearsData,
  shape: Shape,
): GearsData | null {
  const wanted = between(next, shape.pegs);
  const isGood = (d: GearsData): boolean => {
    if (pegsOnChains(d).size < d.pegs.length) return false;
    // Only a sleeping gear can close a second way to win.
    if (shape.still > 0) return true;
    const all = study(d);
    const ways = all && joins(all);
    return !!ways && ways.length <= shape.ways[1] && winsOf(all).length === 1;
  };
  let d = plan;
  let gears = gearsOn(d);
  for (let n = 0; n < PEG_TRIES && d.pegs.length < wanted; n++) {
    const one = withPeg(next, d, gears, [...fixedOf(d), ...gears]);
    if (!one) continue;
    if (isGood(one)) {
      d = one;
      gears = gearsOn(d);
      n = 0;
      continue;
    }
    if (one.pegs.length === wanted) continue;
    const last = fitting(one, one.pegs[d.pegs.length]);
    for (let m = 0; m < SECOND_TRIES; m++) {
      const two = withPeg(next, one, [...gears, ...last], last);
      if (!two || !isGood(two)) continue;
      d = two;
      gears = gearsOn(d);
      n = 0;
      break;
    }
  }
  return d.pegs.length === wanted ? d : null;
}

/** The plan with all that hides it, or why nothing of it is fair. */
function hidden(
  next: () => number,
  plan: GearsData,
  shape: Shape,
): GearsData | { no: string } {
  const d = withFalsePegs(next, plan, shape);
  if (!d) return { no: "too few false pegs" };
  if (shape.still === 0)
    return isFair(d, shape) ? trimmed(d) : { no: "not fair" };
  const all = study(d);
  if (!all || winsOf(all).length < 2)
    return { no: "nothing for a sleeping gear to close" };
  // To be safe: `isFair` counts them again beside the sleeping gear.
  if (joins(all).length < shape.ways[0]) return { no: "too few ways" };
  const places = shuffler(next)(sleepers(d, all)).slice(0, SLEEPER_TRIES);
  if (places.length === 0) return { no: "no place for a sleeping gear" };
  const asleep = places
    .map((gear): GearsData => ({ ...d, still: [gear] }))
    .find((board) => isFair(board, shape));
  return asleep ? trimmed(asleep) : { no: "not fair" };
}

/** Whether one placement wins, nothing is unclear and each peg is a real one. */
function isFair(d: GearsData, shape: Shape): boolean {
  const all = study(d);
  if (!all || winsOf(all).length !== 1) return false;
  const ways = joins(all);
  return (
    ways.length >= shape.ways[0] &&
    ways.length <= shape.ways[1] &&
    wholeOf(d, ways) >= shape.whole &&
    d.pegs.every((_, peg) => ways.some((on) => on[peg] > 0)) &&
    !flaw(d)
  );
}

/** What the effort is made of; null when there are too many placements. */
function rated(d: GearsData) {
  const all = study(d);
  if (!all) return null;
  const ways = joins(all);
  return {
    effort: Math.round(
      500 * (d.tray.length - 3) +
        150 * d.pegs.length +
        800 * (d.bells.length - 1) +
        500 * d.still.length +
        100 * Math.log2(1 + ways.length),
    ),
    ways: ways.length,
    whole: wholeOf(d, ways),
    placements: all.size,
  };
}

/** A place on the board turned, one of eight ways. */
const turned = (turn: number, [x, y, ...rest]: readonly number[]) => {
  const [a, b] = turn & 1 ? [y, x] : [x, y];
  return [turn & 2 ? -a : a, turn & 4 ? -b : b, ...rest];
};
const TURNS = [0, 1, 2, 3, 4, 5, 6, 7];

/**
 * The least text over the turns of the board, wherever it lies and whichever
 * way the motor turns: nothing falls here, and with all arrows turned round the
 * same gears win.
 */
function same(data: unknown): string {
  const { motor, bells, still, pegs, tray } = data as GearsData;
  const sorted = (list: number[][]) => list.map(canonical).sort();
  const texts = TURNS.map((turn) => {
    const at = pegs.map((peg) => turned(turn, peg));
    const left = Math.min(...at.map(([x]) => x));
    const top = Math.min(...at.map(([, y]) => y));
    const placed = (list: readonly (readonly number[])[]) =>
      sorted(
        list
          .map((place) => turned(turn, place))
          .map(([x, y, ...rest]) => [x - left, y - top, ...rest]),
      );
    return canonical([
      placed([motor.slice(0, 3)]),
      placed(bells.map(([x, y, r, way]) => [x, y, r, way * motor[3]])),
      placed(still),
      placed(pegs),
      [...tray].sort(),
    ]);
  });
  return texts.sort()[0];
}

/** A board and the gears that win on it, where they belong. */
type Answer = GearsData & { gears: Gear[] };

const answerOf = (d: GearsData): Answer => {
  const all = study(d);
  if (!all) throw new Error("gears: too many placements");
  const [on] = winsOf(all);
  const gears = d.pegs.flatMap(([x, y], peg): Gear[] =>
    on[peg] ? [[x, y, on[peg]]] : [],
  );
  return { ...d, gears };
};

/**
 * Whether two boards have the same pegs but for one, however one of them is
 * turned and wherever it lies. Few places touch a gear exactly, so separate
 * tries often end with the same pegs.
 */
function hasPegsOf(a: Answer, b: Answer): boolean {
  const enough = Math.max(a.pegs.length, b.pegs.length) - 1;
  const textOf = (x: number, y: number) => `${x},${y}`;
  const there = new Set(b.pegs.map(([x, y]) => textOf(x, y)));
  return TURNS.some((turn) => {
    const pegs = a.pegs.map((peg) => turned(turn, peg));
    return pegs.some(([ax, ay]) =>
      b.pegs.some(([bx, by]) => {
        const isThere = ([x, y]: readonly number[]) =>
          there.has(textOf(x + bx - ax, y + by - ay));
        return pegs.filter(isThere).length >= enough;
      }),
    );
  });
}

/**
 * Whether two boards have nearly the same answer, turned and shifted alike: the
 * same gears near the same places, and the ends of their chains as well. Which
 * end is the motor does not count: it is the same chain from the other side.
 */
function hasAnswerOf(a: Answer, b: Answer): boolean {
  const ends = [b.motor, ...b.bells];
  return TURNS.some((turn) => {
    const from = [a.motor, ...a.bells].map((end) => turned(turn, end));
    const gears = a.gears.map((gear) => turned(turn, gear));
    return ends.some((end) =>
      SHIFTS.some(([right, down]) => {
        const dx = end[0] - from[0][0] + right;
        const dy = end[1] - from[0][1] + down;
        const isNear = (
          [x, y]: readonly number[],
          [toX, toY]: readonly number[],
          most: number,
        ) => (x + dx - toX) ** 2 + (y + dy - toY) ** 2 <= most ** 2;
        /** Each of them near another end. */
        const arePaired = (
          [first, ...rest]: readonly number[][],
          left: readonly (readonly number[])[],
        ): boolean =>
          !first ||
          left.some(
            (to) =>
              isNear(first, to, NEAR_ENDS) &&
              arePaired(
                rest,
                left.filter((other) => other !== to),
              ),
          );
        return (
          arePaired(from, ends) &&
          gears.every((gear) =>
            b.gears.some(
              (to) => gear[2] === to[2] && isNear(gear, to, NEAR_GEARS),
            ),
          )
        );
      }),
    );
  });
}

/**
 * What the board plays like: how many placements of the same gears join, jam
 * and win. The same for two boards on which the same gears touch each other,
 * wherever they are.
 */
function playOf(d: GearsData): string {
  const counts = new Map<string, number>();
  for (const { on, isJoined, isJammed, isWon } of study(d)?.values() ?? []) {
    const sizes = on.filter((r) => r > 0).sort();
    const key = canonical([sizes, isJoined, isJammed, isWon]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return canonical([...counts].map(canonical).sort());
}

export const maker = (): Generator => {
  /** What the boards so far play like, hand-made ones too. */
  const plays = new Set<string>();
  const answers: Answer[] = [];
  /** Medium boards with many ways, less those with few, and one. */
  let lead = 1;
  return {
    make(next, aim) {
      const shape: Shape =
        aim === "medium" && lead === 0
          ? { ...SHAPES.medium, ways: [MANY_WAYS, SHAPES.medium.ways[1]] }
          : SHAPES[aim];
      let data: ReturnType<typeof hidden> = { no: "no room for the chain" };
      for (let n = 0; n < PLANS && "no" in data; n++) {
        const [most, other] = shuffler(next)(RADII);
        const tray = shuffler(next)(
          Array.from({ length: shape.tray }, (_, i) =>
            i === 0 ? other : most,
          ),
        );
        const plan = planted(next, tray, shape.bells);
        if (plan)
          data = hidden(next, dataOf(plan, next() < 0.5 ? 1 : -1), shape);
      }
      if ("no" in data) return data;
      const found = rated(data);
      if (!found) return { no: "too many placements" };
      if (direct(data) !== (aim === "easy"))
        return { no: aim === "easy" ? "not direct" : "direct" };
      const answer = answerOf(data);
      const tray = canonical([...data.tray].sort());
      const others = answers.filter(
        (other) => canonical([...other.tray].sort()) === tray,
      );
      if (others.some((other) => hasPegsOf(answer, other)))
        return { no: "the pegs of another" };
      if (others.some((other) => hasAnswerOf(answer, other)))
        return { no: "the answer of another" };
      const play = playOf(data);
      if (plays.has(play)) return { no: "plays like another" };
      plays.add(play);
      answers.push(answer);
      if (aim === "medium") lead += found.ways >= MANY_WAYS ? 1 : -1;
      return {
        data,
        effort: found.effort,
        prompt: PROMPTS[aim],
        facts: {
          tray: data.tray.length,
          pegs: data.pegs.length,
          bells: data.bells.length,
          "sleeping gears": data.still.length,
          ways: found.ways,
          "ways that take the whole tray": found.whole,
          placements: found.placements,
          height: data.height ?? HEIGHT,
        },
      };
    },
    same,
    effortOf(data) {
      const found = rated(data as GearsData);
      if (!found?.ways)
        throw new Error("gears: no way, or too many placements");
      return found.effort;
    },
    known(data) {
      plays.add(playOf(data as GearsData));
      answers.push(answerOf(data as GearsData));
    },
  };
};
