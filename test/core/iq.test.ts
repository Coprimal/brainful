import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { readLevelFiles, stamp } from "../../scripts/level-files.ts";
import { random } from "../../src/core/economy/daily.ts";
import {
  averageOf,
  BANDS,
  bandOf,
  bandRange,
  DIFFICULTY,
  estimate,
  isLong,
  marginOf,
  nextStep,
  type Outcome,
  pickLevel,
  rangeOf,
  SCALE,
  SIZE,
  scoreOf,
  unplayed,
} from "../../src/core/iq.ts";
import { type Level, type Ranked, ranked } from "../../src/core/level.ts";
import { levelType } from "../../src/core/registry.ts";
import { limitOf, varies } from "../../src/core/vary.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** Sums in another order differ in the last digits. */
const EPS = 1e-9;

const drawn = (next: () => number, count: number): Outcome[] =>
  Array.from({ length: count }, () => Math.floor(next() * 4) as Outcome);

const always = (outcome: Outcome, count = SIZE): Outcome[] =>
  new Array<Outcome>(count).fill(outcome);

/** The labels a test with these outcomes gives, one after the other. */
function stair(outcomes: readonly Outcome[]): Ranked[] {
  const labels: Ranked[] = [];
  let label: Ranked = "medium";
  for (const outcome of outcomes) {
    labels.push(label);
    label = nextStep(label, outcome);
  }
  return labels;
}

const rate = (labels: readonly Ranked[], outcomes: readonly Outcome[]) =>
  estimate(
    labels.map((label, i) => ({
      difficulty: DIFFICULTY[label],
      outcome: outcomes[i],
    })),
  );

test("a better outcome never lowers the score", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const outcomes = drawn(random(`better:${seed}`), SIZE);
    const labels = stair(outcomes);
    const { theta } = rate(labels, outcomes);
    for (const [i, outcome] of outcomes.entries()) {
      if (outcome === 3) continue;
      const better = [...outcomes];
      better[i] = (outcome + 1) as Outcome;
      expect(
        rate(labels, better).theta,
        `${outcomes}, puzzle ${i + 1} better`,
      ).toBeGreaterThanOrEqual(theta - EPS);
    }
  }
});

test("nothing solved is 0 %, everything solved fastest is 100 %", () => {
  const [worst, best] = ([0, 3] as const).map((outcome) => {
    const outcomes = always(outcome);
    const { theta, se } = rate(stair(outcomes), outcomes);
    // The very ends, not only a score that is cut off there.
    expect(theta).toBeCloseTo(outcome ? SCALE.full : SCALE.zero, 2);
    const score = scoreOf(theta);
    return [score, ...rangeOf(score, marginOf(se))];
  });
  expect(worst).toEqual([0, 0, expect.any(Number)]);
  expect(best).toEqual([100, expect.any(Number), 100]);
});

test("today's levels give a test of as many types, at most one of them long", () => {
  const levels = stamp(
    readLevelFiles(ROOT).map((l) => l.file),
    "2026-12-24",
  ).filter(ranked);
  const known = new Map<string, boolean>();
  const canVary = (level: Level): boolean => {
    const exam = levelType(level.type)?.exam;
    const can = known.get(level.id) ?? (!!exam && varies(exam, level));
    known.set(level.id, can);
    return can;
  };

  const longOne = (level: Level & { difficulty: Ranked }): boolean => {
    const exam = levelType(level.type)?.exam;
    return !!exam && isLong(limitOf(exam, level));
  };
  // Else the rule is not tried out.
  expect(levels.filter(longOne).length).toBeGreaterThan(1);

  for (let seed = 1; seed <= 20; seed++) {
    const next = random(`picks:${seed}`);
    for (const outcomes of [always(0), always(3), drawn(next, SIZE)]) {
      const usedTypes = new Set<string>();
      let wanted: Ranked = "medium";
      let long = 0;
      for (const [i, outcome] of outcomes.entries()) {
        const at = `seed ${seed}, outcomes ${outcomes}, puzzle ${i + 1}`;
        const level = pickLevel({
          levels,
          wanted,
          usedTypes,
          met: new Map(),
          solved: new Set(),
          canVary,
          barred: (l) => long > 0 && longOne(l),
          next,
        });
        if (!level) throw new Error(`${at}: no level`);
        expect(canVary(level), `${at}: ${level.id} can vary`).toBe(true);
        expect(usedTypes, `${at}: type`).not.toContain(level.type);
        usedTypes.add(level.type);
        // The label that was asked for, too: enough short levels have it.
        expect(level.difficulty, `${at}: label`).toBe(wanted);
        if (longOne(level)) long++;
        expect(long, `${at}: long puzzles`).toBeLessThanOrEqual(1);
        wanted = nextStep(level.difficulty, outcome);
      }
    }
  }
});

test("a level never met goes first, then the one met longest ago", () => {
  const level = (id: string) => ({ id, type: id, difficulty: "hard" as const });
  const levels = ["lately", "never", "long-ago", "between"].map(level);
  for (let seed = 1; seed <= 20; seed++) {
    const next = random(`met:${seed}`);
    const usedTypes = new Set<string>();
    const order = levels.map(() => {
      const picked = pickLevel({
        levels,
        wanted: "hard",
        usedTypes,
        met: new Map([
          ["lately", 3000],
          ["long-ago", 1000],
          ["between", 2000],
        ]),
        // Solved in normal play counts only among equals.
        solved: new Set(["never", "long-ago"]),
        canVary: () => true,
        barred: () => false,
        next,
      });
      usedTypes.add(picked?.type ?? "");
      return picked?.id;
    });
    expect(order).toEqual(["never", "long-ago", "between", "lately"]);
  }
});

test("quitting never scores better than playing on and failing", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const next = random(`quit:${seed}`);
    for (let k = 0; k < SIZE; k++) {
      const played = drawn(next, k);
      const at = `stopped after ${k}: ${played}`;
      const labels = stair(played);
      const label = labels.at(-1);
      const last = label && { label, outcome: played[k - 1] };
      const failing = [...played, ...always(0, SIZE - k)];
      const quit = rate([...labels, ...unplayed(last, SIZE - k)], failing);

      expect(quit, at).toEqual(rate(stair(failing), failing));
      for (let i = 0; i < 10; i++) {
        const other = [...played, ...drawn(next, SIZE - k)];
        expect(quit.theta, `${at}, against ${other}`).toBeLessThanOrEqual(
          rate(stair(other), other).theta + EPS,
        );
      }
    }
  }
});

test("an average is of the last 3 tests' thetas, not of their scores", () => {
  /** A test that ended on that day, with that score before rounding. */
  const finished = (day: string, score: number) => ({
    week: day,
    finishedAt: Date.parse(day),
    theta: SCALE.zero + (score / 100) * (SCALE.full - SCALE.zero),
    se: 0.4,
  });
  // As scores 61, 61 and 60, whose mean would round to 61.
  const last = [
    finished("2026-12-21", 60.6),
    finished("2026-12-07", 60.6),
    finished("2026-12-14", 60.1),
  ];
  const older = finished("2026-11-30", 95);
  const from = "2026-11-30";
  expect(averageOf([...last, older], from)).toMatchObject({
    score: 60,
    tests: 3,
  });
  // Before the window a test does not count, even when there are fewer than 3.
  const before = finished("2026-11-23", 95);
  expect(averageOf([before, last[2]], from)).toMatchObject({
    score: 60,
    tests: 1,
  });
});

test("a held level is in no test, even as the only one left", () => {
  const held = "l-m01";
  const pick = (ids: string[]) =>
    pickLevel({
      levels: ids.map((id) => ({ id, type: id, difficulty: "medium" })),
      wanted: "medium",
      usedTypes: new Set(),
      met: new Map(),
      solved: new Set(),
      canVary: () => true,
      barred: () => false,
      next: () => 0,
    })?.id;
  expect(pick([held, "other"])).toBe("other");
  expect(pick([held])).toBeUndefined();
});

test("a super hard level is in no test, even as the only one left", () => {
  const levels = (["easy", "medium", "hard", "superhard"] as const).map(
    (difficulty) => ({ id: difficulty, type: "slide", difficulty }),
  );
  expect(levels.map(ranked)).toEqual([true, true, true, false]);

  let left = levels.filter(ranked);
  const pick = () => {
    const picked = pickLevel({
      levels: left,
      wanted: "hard",
      // Empty, so that only the levels themselves can run out.
      usedTypes: new Set(),
      met: new Map(),
      solved: new Set(),
      canVary: () => true,
      barred: () => false,
      next: () => 0,
    });
    left = left.filter((l) => l !== picked);
    return picked?.id;
  };
  expect([pick(), pick(), pick()]).toEqual(["hard", "medium", "easy"]);
  expect(pick()).toBeUndefined();
});

test("a barred level comes only when no other level is left", () => {
  const level = (id: string, difficulty: Ranked) => ({
    id,
    type: id,
    difficulty,
  });
  const levels = [level("long", "hard"), level("short", "easy")];
  const pick = (usedTypes: string[]) =>
    pickLevel({
      levels,
      wanted: "hard",
      usedTypes: new Set(usedTypes),
      met: new Map(),
      solved: new Set(),
      canVary: () => true,
      barred: (l) => l.id === "long",
      next: () => 0,
    })?.id;
  // Another label before a second long puzzle, a long one before none.
  expect(pick([])).toBe("short");
  expect(pick(["short"])).toBe("long");
  expect(pick(["short", "long"])).toBeUndefined();
});

test("the bands share out every score, each from its theta on", () => {
  const ranges = BANDS.map((_, i) => bandRange(i));
  // Held here: the page shows them, and a new SCALE moves them.
  expect(ranges).toEqual([
    [0, 28],
    [29, 54],
    [55, 66],
    [67, 79],
    [80, 100],
  ]);
  BANDS.forEach(({ id, from }, i) => {
    const [low, high] = ranges[i];
    expect(scoreOf(from)).toBe(low);
    expect([bandOf(low), bandOf(high)]).toEqual([id, id]);
  });
});
