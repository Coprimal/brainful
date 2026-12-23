import { describe, expect, it } from "vitest";
import e01 from "../../levels/sight/vw-e01.json";
import h01 from "../../levels/sight/vw-h01.json";
import m01 from "../../levels/sight/vw-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/sight.ts";
import {
  check,
  flip,
  levelProblem,
  linesOf,
  type SightData,
  seen,
} from "../../src/core/types/sight-sim.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;

/** Every way to put a and b once into each row and column of 3 x 3. */
const BOARDS = (() => {
  const rows = ["ab.", "a.b", "ba.", "b.a", ".ab", ".ba"];
  return rows
    .flatMap((r) => rows.flatMap((s) => rows.map((t) => [r, s, t])))
    .filter((g) => linesOf(g).every((l) => l.includes("a") && l.includes("b")));
})();

/** The board's level with every view shown. */
function allViews(rows: string[]): SightData {
  const n = rows.length;
  const lines = linesOf(rows);
  const across = lines.slice(0, n);
  const down = lines.slice(n);
  return {
    n,
    shapes: new Set(rows.join("").replaceAll(".", "")).size,
    top: down.map(seen).join(""),
    right: across.map((l) => seen(flip(l))).join(""),
    bottom: down.map((l) => seen(flip(l))).join(""),
    left: across.map(seen).join(""),
  };
}

const BOARD = [".cab", "abc.", "c.ba", "ba.c"];
const DATA = allViews(BOARD);

describe("sight verify", () => {
  it.each([e01, m01, h01])("accepts the solution of $id, its only one", (l) => {
    expect(verify(level(l.data), solution(l.data))).toEqual({ ok: true });
    expect(unique(l.data)).toBe("unique");
  });

  it("reads the views from each side", () => {
    expect(DATA).toEqual({
      n: 4,
      shapes: 3,
      top: "acab",
      right: "bcac",
      bottom: "babc",
      left: "cacb",
    });
    expect(verify(level(DATA), { rows: BOARD })).toEqual({ ok: true });
  });

  it.each(["top", "right", "bottom", "left"] as const)(
    "refuses a wrong view at the %s",
    (side) => {
      const data = { ...DATA, [side]: DATA[side].replace("a", "b") };
      expect(verify(level(data), { rows: BOARD }).reason).toBe("view");
    },
  );

  it("refuses a repeat, a missing shape and a given that changed", () => {
    const reason = (rows: string[], data = DATA) =>
      verify(level(data), { rows }).reason;
    expect(reason(["acab", ...BOARD.slice(1)])).toBe("repeat");
    expect(reason(["..ab", ...BOARD.slice(1)])).toBe("missing");
    const givens = ["a...", "....", "....", "...."];
    expect(reason(BOARD, { ...DATA, givens })).toBe("given-changed");
    expect(reason(BOARD.slice(1))).toBe("bad-board");
    expect(verify(level(DATA), { rows: [".xab"] }).reason).toBe(
      "invalid-submission",
    );
  });
});

describe("sight levels", () => {
  it("refuses bad sizes, sides and givens", () => {
    const bad = (patch: object) => levelProblem({ ...DATA, ...patch });
    expect(levelProblem(DATA)).toBeNull();
    expect(levelProblem(null)).toBe("not-an-object");
    expect(bad({ n: 6 })).toBe("size");
    expect(bad({ shapes: 4 })).toBe("shapes");
    expect(bad({ top: "aca" })).toBe("side");
    expect(bad({ shapes: 2 })).toBe("side");
    expect(bad({ givens: ["a..."] })).toBe("givens");
    expect(bad({ givens: ["a...", "a...", "....", "...."] })).toBe(
      "givens-repeat",
    );
    expect(schema.safeParse({ ...DATA, extra: 1 }).success).toBe(false);
  });

  it("counts what trying every small board counts", () => {
    expect(BOARDS).toHaveLength(12);
    const found = new Set<string>();
    for (const board of BOARDS) {
      const full = allViews(board);
      // Every choice of clues to leave out, and one clue that is not true.
      for (let keep = 0; keep < 4096; keep += 7) {
        const cut = (side: string, at: number) =>
          [...side].map((c, i) => ((keep >> (at + i)) & 1 ? c : ".")).join("");
        const data: SightData = {
          ...full,
          top: cut(full.top, 0),
          right: cut(full.right, 3),
          bottom: cut(full.bottom, 6),
          left: cut(keep % 5 ? full.left : full.right, 9),
        };
        const count = BOARDS.filter((b) => check(data, b).ok).length;
        const want = count > 1 ? "multiple" : count === 1 ? "unique" : "none";
        expect(unique(data), JSON.stringify(data)).toBe(want);
        expect(solution(data) !== null).toBe(count > 0);
        found.add(want);
      }
    }
    expect([...found].sort()).toEqual(["multiple", "none", "unique"]);
  });

  it("calls a board direct only when one line at a time fills it", () => {
    expect(direct(e01.data)).toBe(true);
    // Every view but no given: no line settles a cell alone.
    const bare = allViews([".ba", "ba.", "a.b"]);
    expect(unique(bare)).toBe("unique");
    expect(direct(bare)).toBe(false);
    // One line at a time is enough, but five shapes are left to place.
    const five = { ...bare, givens: ["...", ".a.", "..."] };
    expect(unique(five)).toBe("unique");
    expect(direct(five)).toBe(false);
    expect(direct({ ...five, givens: ["...", ".a.", "..b"] })).toBe(true);
    expect(direct(m01.data)).toBe(false);
  });
});
