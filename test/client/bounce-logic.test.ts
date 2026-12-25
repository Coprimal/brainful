import { describe, expect, it } from "vitest";
import e01 from "../../levels/bounce/bn-e01.json";
import h01 from "../../levels/bounce/bn-h01.json";
import m01 from "../../levels/bounce/bn-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import { leapOf, pointAt, R } from "../../src/client/types/bounce/flight.ts";
import {
  KEYS,
  lessonsOf,
  TURN_BOARD,
  yardOf,
} from "../../src/client/types/bounce/guide-data.ts";
import {
  nextHint,
  type Placed,
  reviewSetup,
  runOf,
  type Setup,
  springsOf,
  stillTrue,
  submissionOf,
  tapped,
  without,
} from "../../src/client/types/bounce/logic.ts";
import { cellOf, itemsOf } from "../../src/client/types/bounce/Shapes.tsx";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/bounce.ts";
import {
  type Hop,
  isFree,
  levelProblem,
  parseYard,
  type Yard,
} from "../../src/core/types/bounce-sim.ts";
import { isLegal } from "../../src/core/types/bounce-solve.ts";

const LEVELS = [
  ["bn-e01", e01],
  ["bn-m01", m01],
  ["bn-h01", h01],
] as const;
const yardIn = (data: unknown) => parseYard(data) as Yard;
const DIRS = ["U", "R", "D", "L"] as const;

/** Numbers that look random and are the same in every run. */
function dice(seed: number) {
  let n = seed;
  return (below: number) => {
    n = (n * 1103515245 + 12345) % 2147483648;
    return Math.floor((n / 2147483648) * below);
  };
}

function anySetup(yard: Yard, count: number, roll: ReturnType<typeof dice>) {
  const free = yard.ground.flatMap((_, i) => (isFree(yard, i) ? [i] : []));
  return Array.from({ length: count }, (): Placed => {
    const [cell = 0] = free.splice(roll(free.length), 1);
    return { cell, dir: DIRS[roll(4)] ?? "U" };
  });
}

describe.each(LEVELS)("the bounce board of %s", (_, level) => {
  const yard = yardIn(level.data);

  it("reaches every spring by taps, and takes it away again", () => {
    for (const [cell] of yard.ground.entries()) {
      const first = tapped(yard, [], cell);
      if (!isFree(yard, cell)) {
        expect(first).toEqual([]);
        continue;
      }
      const ways = new Set<string>();
      let setup = first;
      for (let i = 0; i < 4; i++) {
        ways.add(springsOf(setup).get(cell) ?? "");
        setup = tapped(yard, setup, cell);
      }
      expect([...ways].sort()).toEqual([...DIRS].sort());
      expect(setup).toEqual(first);
      expect(without(setup, cell)).toEqual([]);
    }
  });

  it("moves the last touched spring once all are placed", () => {
    const roll = dice(3);
    const full = anySetup(yard, yard.springs, roll);
    const cell = yard.ground.findIndex(
      (_, i) => isFree(yard, i) && full.every((s) => s.cell !== i),
    );
    const next = tapped(yard, full, cell);
    expect(next).toEqual([
      ...full.slice(0, -1),
      { cell, dir: full.at(-1)?.dir },
    ]);
  });

  it("is led to the basket by hints from any setup", () => {
    const roll = dice(7);
    const starts: Setup[] = [[]];
    for (let i = 0; i < 60; i++)
      starts.push(anySetup(yard, roll(yard.springs + 1), roll));
    starts.push(anySetup(yard, yard.springs, roll));
    for (const start of starts) {
      let setup = start;
      let presses = 0;
      for (let hint = nextHint(yard, setup); hint; ) {
        setup = hint.setup;
        expect(isLegal(yard, springsOf(setup))).toBe(true);
        expect(++presses).toBeLessThanOrEqual(2 * yard.springs);
        hint = nextHint(yard, setup);
      }
      const submission = submissionOf(yard, setup);
      expect(verify(level as unknown as Level, submission)).toEqual({
        ok: true,
      });
      expect(springsOf(reviewSetup(yard, submission))).toEqual(
        springsOf(setup),
      );
    }
  });

  it("keeps of a drawn way only what the ball would still do", () => {
    const roll = dice(11);
    for (let i = 0; i < 300; i++) {
      const before = anySetup(yard, yard.springs, roll);
      const after = tapped(yard, before, roll(yard.ground.length));
      const [old, now] = [runOf(yard, before).hops, runOf(yard, after).hops];
      const kept = stillTrue(old, runOf(yard, after)).length;
      // The way through the air: the same up to there, another one after it.
      const way = (hop: Hop | undefined) =>
        hop && [hop.from, hop.to, hop.dir, hop.peak].join();
      for (let n = 0; n < kept; n++) expect(way(now[n])).toBe(way(old[n]));
      if (kept < old.length) expect(way(now[kept])).not.toBe(way(old[kept]));
    }
  });

  it("flies over the floors, never through them", () => {
    const roll = dice(5);
    for (let i = 0; i < 300; i++) {
      const setup = anySetup(yard, yard.springs, roll);
      const springs = springsOf(setup);
      for (const hop of runOf(yard, setup).hops) {
        const leap = leapOf(yard, springs, hop);
        for (let n = 0; n <= 40; n++) {
          const [x, y, z] = pointAt(leap, n / 40);
          if (x < 0 || y < 0 || x >= yard.w || y >= yard.h) continue;
          const floor = yard.ground[Math.floor(y) * yard.w + Math.floor(x)];
          expect(z).toBeGreaterThanOrEqual((floor ?? 0) - R);
        }
      }
    }
  });
});

describe("the Bounce guide", () => {
  const lessons = lessonsOf(true);

  it("ends its demos in the basket, with one miss before", () => {
    for (const { data, board, frames } of lessons) {
      expect(levelProblem(data)).toBeUndefined();
      const flights = frames.filter(({ isFlight }) => isFlight);
      const ends = flights.map(({ setup }) => runOf(board, setup).end);
      expect(ends).toHaveLength(2);
      expect(ends[0]).not.toBe("in");
      expect(ends[1]).toBe("in");
      expect(frames.at(-1)?.solved).toBe(true);
    }
  });

  it("shows what each rule says", () => {
    const [springs, heights] = lessons;
    const [three, high, wall, edge] = heights?.rules ?? [];
    const go = (rule: typeof three) =>
      rule ? runOf(yardOf(rule), rule.setup) : null;
    expect(go(three)?.hops.map(({ dir, peak }) => [dir, peak])).toEqual([
      ["R", 3],
      ["R", 2],
      ["R", 1],
    ]);
    expect(go(high)?.hops.length).toBeGreaterThan(3);
    expect(go(wall)?.end).toBe("wall");
    expect(go(edge)?.end).toBe("off");
    expect(springs?.rules).toHaveLength(7);
    expect(lessonsOf(false)[0]?.rules).toHaveLength(5);
  });

  it("keeps its texts short", () => {
    const texts = [
      ...lessons.flatMap(({ text, rules }) => [
        text,
        ...rules.map((r) => r.text),
      ]),
      TURN_BOARD,
    ];
    for (const text of texts) expect(checkText(text)).toEqual([]);
    for (const { text } of KEYS) expect(checkText(text)).toEqual([]);
  });

  it("names every item so that a tap finds its cell", () => {
    const yard = yardIn(m01.data);
    const setup = tapped(yard, [], yard.gems[0] ?? 0);
    const ids = itemsOf(yard, setup).map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [`spring ${yard.gems[0]}`, `gem ${yard.gems[0]}`])
      expect([ids.includes(id), cellOf(id)]).toEqual([true, yard.gems[0]]);
  });
});
