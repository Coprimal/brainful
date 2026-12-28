import { describe, expect, it } from "vitest";
import easy from "../../levels/cubes/cb-e01.json" with { type: "json" };
import hard from "../../levels/cubes/cb-h01.json" with { type: "json" };
import medium from "../../levels/cubes/cb-m01.json" with { type: "json" };
import { checkText } from "../../src/client/help/script.ts";
import {
  framesOf,
  LESSONS,
  RULES,
} from "../../src/client/types/cubes/guide-data.ts";
import {
  CAPTION,
  nextHint,
  put,
  roomOf,
  spread,
  startOf,
  submissionOf,
  type Typed,
} from "../../src/client/types/cubes/logic.ts";
import { questionOf } from "../../src/client/types/cubes/words.ts";
import { viewSize } from "../../src/core/iso.ts";
import {
  answerOf,
  type CubesData,
  check,
  levelProblem,
  solidOf,
} from "../../src/core/types/cubes-sim.ts";
import { T } from "./t.ts";

const LEVELS = [easy, medium, hard].map(
  (l) => [l.id, l.data as CubesData] as const,
);

describe("cubes hints", () => {
  it.each(LEVELS)("%s: end in numbers verify accepts", (_id, d) => {
    const wrong = startOf(d).map(() => "99");
    for (const from of [startOf(d), wrong]) {
      let typed: Typed = from;
      let stages = d.rows.map(() => 0);
      let presses = 0;
      for (
        let hint = nextHint(d, typed, 1, stages);
        hint;
        hint = nextHint(d, typed, 1, stages)
      ) {
        const { at } = hint;
        if (hint.kind === "put") typed = put(typed, at, hint.digits);
        else {
          const { stage } = hint;
          stages = stages.map((s, i) => (i === at ? stage : s));
        }
        expect(++presses).toBeLessThanOrEqual(3 * d.rows.length);
      }
      expect(check(d, submissionOf(typed)?.numbers ?? [])).toEqual({
        ok: true,
      });
    }
  });
});

describe("cubes board", () => {
  it.each(LEVELS)("%s: keeps every layer inside its picture", (_id, d) => {
    const room = roomOf(d.rows);
    const full = viewSize({ ...room, angle: 0 }, 0);
    for (const row of d.rows) {
      const { w, d: h, top } = solidOf(row);
      const slab = viewSize({ w, h, top: 1, angle: 0 }, 0);
      const spots = spread(room, row);
      expect(spots.map((s) => s.z)).toEqual(
        Array.from({ length: top }, (_, i) => top - 1 - i),
      );
      for (const { x, y, scale, caption } of spots) {
        const half = (slab.width * scale) / 2;
        expect(Math.abs(x) + half).toBeLessThanOrEqual(full.width / 2 + 1e-6);
        expect(y + slab.y * scale).toBeGreaterThanOrEqual(full.y - 1e-6);
        expect(caption + CAPTION / 2).toBeLessThanOrEqual(
          full.y + full.height + 1e-6,
        );
      }
    }
  });

  it("asks every kind of question in both languages", () => {
    const rows = LEVELS.flatMap(([, d]) => d.rows);
    expect(new Set(rows.map((r) => r.kind)).size).toBe(4);
    for (const row of rows) {
      const [en, vi] = [questionOf(row, T.en), questionOf(row, T.vi)];
      expect(en).toMatch(/\?$/);
      expect(vi).toMatch(/\?$/);
      if (row.kind === "painted") {
        expect(en).toContain(`exactly ${row.sides} `);
        expect(vi).toContain(`đúng ${row.sides} `);
      }
    }
  });
});

describe("cubes guide data", () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: is a play that ends solved, only at its end",
    (_id, lesson) => {
      expect(levelProblem({ rows: LESSONS.map((l) => l.row) })).toBeNull();
      const frames = framesOf(lesson);
      expect(frames.findIndex((f) => f.solved)).toBe(frames.length - 1);
      expect(frames.at(-1)?.typed).toBe(String(answerOf(lesson.row)));
    },
  );

  it("shows one wrong number, set right after it", () => {
    const wrong = LESSONS.flatMap(framesOf).filter((f) => f.isWrong);
    expect(wrong).toHaveLength(1);
  });

  it("says it in a few short words", () => {
    for (const text of [...LESSONS.map((l) => l.text), ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
