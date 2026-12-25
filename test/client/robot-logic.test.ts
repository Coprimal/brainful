import { describe, expect, it } from "vitest";
import easy from "../../levels/robot/r-e01.json";
import hard from "../../levels/robot/r-h01.json";
import medium from "../../levels/robot/r-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  KEYS,
  LESSONS,
  sceneOf,
} from "../../src/client/types/robot/guide-data.ts";
import {
  across,
  along,
  clean,
  emptyOf,
  filmOf,
  nextHint,
  PLAIN,
  type Program,
  panelOf,
  type RobotData,
  reviewProgram,
  slotAt,
  swap,
  toolAt,
  toolsOf,
  use,
} from "../../src/client/types/robot/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/robot.ts";
import { check } from "../../src/core/types/robot-sim.ts";

const LEVELS = [easy, medium, hard].map(
  (l) => [l.id, l.data as RobotData, l as unknown as Level] as const,
);
const E = easy.data as RobotData;
const M = medium.data as RobotData;
const at = (row: number, slot: number) => ({ row, slot });

describe("robot: hints", () => {
  it.each(LEVELS)("%s: lead to a program that verify accepts", (_id, d, l) => {
    const wrong = d.slots.map((n) => Array<string>(n).fill("R"));
    for (const from of [emptyOf(d), wrong]) {
      let p: Program = from;
      let n = 0;
      for (let h = nextHint(d, p); h; h = nextHint(d, p)) {
        expect(h.program).not.toBe(p);
        p = h.program;
        expect(++n).toBeLessThanOrEqual(24);
      }
      expect(verify(l, { program: clean(p) })).toEqual({ ok: true });
    }
  });
});

describe("robot: writing a program", () => {
  it("keeps a slot's color when its command changes, and the other way", () => {
    let p = use(emptyOf(E), at(0, 1), "r");
    expect(p[0]?.[1]).toBe("r");
    // A color alone is no command yet.
    expect(clean(p)[0]?.[1]).toBe("");
    p = use(p, at(0, 1), "F");
    expect(p[0]?.[1]).toBe("rF");
    expect(use(p, at(0, 1), "L")[0]?.[1]).toBe("rL");
    expect(use(p, at(0, 1), "b")[0]?.[1]).toBe("bF");
    expect(use(p, at(0, 1), "r")[0]?.[1]).toBe("F");
    expect(use(p, at(0, 1), PLAIN)[0]?.[1]).toBe("F");
    expect(use(emptyOf(E), at(0, 1), PLAIN)[0]?.[1]).toBe("");
    expect(use(p, at(0, 1), "")[0]?.[1]).toBe("");
    const q = swap(use(p, at(0, 4), "L"), at(0, 1), at(0, 4));
    expect(q[0]).toEqual(["", "L", "", "", "rF"]);
  });

  it("goes along the rows and stays at both ends", () => {
    expect(along(M, at(0, 2), 1)).toEqual(at(1, 0));
    expect(along(M, at(1, 0), -1)).toEqual(at(0, 2));
    expect(along(M, at(0, 0), -1)).toEqual(at(0, 0));
    expect(along(M, at(1, 3), 1)).toEqual(at(1, 3));
    expect(across(M, at(1, 3), -1)).toEqual(at(0, 2));
  });

  it("offers calls and colors only where they are of use", () => {
    expect(toolsOf(E)).toEqual({ commands: ["F", "L", "R"], colors: [] });
    expect(toolsOf(M).commands).toEqual(["F", "L", "R", "1", "2"]);
    expect(toolsOf(hard.data as RobotData)).toEqual({
      commands: ["F", "L", "R", "1"],
      colors: ["r", "g", "b"],
    });
  });

  it("offers white beside the colors, and only there", () => {
    const tools = (d: RobotData) => panelOf(d).tools.map((t) => t.tool);
    expect(tools(M)).not.toContain(PLAIN);
    expect(tools(hard.data as RobotData).slice(-4)).toEqual([
      "r",
      "g",
      "b",
      PLAIN,
    ]);
  });

  it("finds each slot and each tool where it is drawn", () => {
    const wide: RobotData = { ...M, slots: [8, 1, 8] };
    for (const d of [E, M, wide, hard.data as RobotData]) {
      const panel = panelOf(d);
      for (const t of panel.tools) {
        expect(toolAt(panel, t)).toBe(t.tool);
        expect(slotAt(d, panel, t)).toBeNull();
      }
      for (const [row, n] of d.slots.entries())
        for (let slot = 0; slot < n; slot++) {
          const p = panel.slot(at(row, slot));
          expect(slotAt(d, panel, p)).toEqual(at(row, slot));
          expect(toolAt(panel, p)).toBeNull();
          expect(p.x).toBeLessThan(panel.w);
        }
    }
  });
});

describe("robot: the run's pictures", () => {
  it("turns the short way round and takes the stars on the way", () => {
    const spin = filmOf(E, [["L", "L", "L", "L", "L"]]);
    expect(spin.frames.map((f) => f.angle)).toEqual([
      90, 0, -90, -180, -270, -360,
    ]);
    const film = filmOf(E, E.solution);
    expect(film.outcome).toBe("solved");
    expect(film.frames.map((f) => f.taken.size)).toEqual([0, 0, 1, 1, 1, 2]);
  });

  it("falls over the edge, not a whole cell beyond it", () => {
    const { outcome, frames } = filmOf(E, [["R", "F", "", "", ""]]);
    expect(outcome).toBe("crashed");
    expect(frames.at(-1)?.y).toBeGreaterThan(2.5);
    expect(frames.at(-1)?.y).toBeLessThan(3);
  });

  it("never takes long, however many steps there are", () => {
    const { frames } = filmOf(hard.data as RobotData, hard.data.solution);
    expect(frames.reduce((sum, f) => sum + f.ms, 0)).toBeLessThan(10_001);
  });
});

describe("robot: review", () => {
  it("shows only a program that works", () => {
    expect(reviewProgram(E, { program: E.solution })).toEqual(E.solution);
    for (const s of [null, {}, { program: [["F"]] }, { program: [[1]] }])
      expect(reviewProgram(E, s)).toEqual(emptyOf(E));
  });
});

describe("robot: guide", () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))(
    "%s: a legal play that ends solved, with no command to spare",
    (_id, { demo }) => {
      expect(check(demo, demo.solution)).toEqual({ ok: true });
      demo.solution.forEach((codes, row) => {
        codes.forEach((_, slot) => {
          const less = use(demo.solution, at(row, slot), "");
          expect(check(demo, less).ok).toBe(false);
        });
      });
    },
  );

  it("needs a color to skip a command where a color is taught", () => {
    const colors = LESSONS.find((l) => l.id === "colors");
    if (!colors) throw new Error("no colors lesson");
    const { film, taps, ms, bands } = sceneOf(colors);
    expect(film.frames.some((f) => f.skipped)).toBe(true);
    // The color goes into the slot before its command.
    expect(taps).toEqual(["F", "r", "L", "1", "run"]);
    expect(bands).toEqual([{ from: 4, to: 4, rest: ms }]);
  });

  it("says it in a few short words", () => {
    const texts = [
      ...LESSONS.flatMap((l) => [
        l.name,
        l.text,
        ...l.rules.map((r) => r.text),
      ]),
      ...KEYS.map((k) => k.text),
    ];
    for (const text of texts) expect(checkText(text)).toEqual([]);
  });
});
