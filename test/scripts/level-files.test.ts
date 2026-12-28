import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  dataFiles,
  readLevelFiles,
  stamp,
  withBands,
} from "../../scripts/level-files.ts";
import type { LevelFile, LevelSource } from "../../src/core/level.ts";
import { levelType } from "../../src/core/registry.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

const file = (
  id: string,
  type: string,
  difficulty: LevelFile["difficulty"],
  no?: number,
): LevelFile => ({
  id,
  type,
  difficulty,
  credit: { name: "Test" },
  data: {},
  ...(no !== undefined && { no, added: "2026-12-01" }),
});

// The registry's order is trail first, maze last.
const files = [
  file("m-1", "maze", "easy", 1),
  file("t-3", "trail", "hard", 1),
  file("t-new", "trail", "easy"),
  file("t-2", "trail", "medium", 5),
  file("t-1", "trail", "easy", 3),
];

describe("withBands", () => {
  const source = (
    id: string,
    more: Partial<LevelSource> = {},
  ): LevelSource => ({
    id,
    type: "fence",
    credit: { name: "Test" },
    data: {},
    ...more,
  });
  const bands = (sources: LevelSource[]) =>
    withBands(sources).map((l) => l.difficulty);

  it("takes the band from the effort's rank, medium without one", () => {
    expect(
      bands([
        source("a", { effort: 90 }),
        source("b", { effort: 1 }),
        source("c", { effort: 7 }),
        source("d"),
      ]),
    ).toEqual(["hard", "easy", "medium", "medium"]);
  });

  it("keeps a typed label, whatever the effort says", () => {
    expect(
      bands([
        source("a", { effort: 1, difficulty: "hard" }),
        source("b", { effort: 2 }),
        source("c", { effort: 3 }),
      ]),
    ).toEqual(["hard", "medium", "hard"]);
  });

  it("makes no level easy that is not solvable step by step", () => {
    const real = readLevelFiles(ROOT)
      .map((l) => l.file)
      .filter((l) => l.type === "fence");
    const direct = real.map((l) => levelType("fence")?.direct?.(l.data));
    expect(new Set(direct)).toEqual(new Set([true, false]));
    const lowest = real.map((l) => source(l.id, { data: l.data, effort: 1 }));
    // Four more per real level, so that the lowest are the lowest fifth.
    const others = [...real, ...real, ...real, ...real].map((_, i) =>
      source(`x-${i}`, { effort: 2 + i }),
    );
    expect(bands([...lowest, ...others]).slice(0, real.length)).toEqual(
      direct.map((d) => (d ? "easy" : "medium")),
    );
  });
});

describe("stamp", () => {
  it("orders by type, difficulty and number, and numbers only new levels", () => {
    const levels = stamp(files, "2026-12-21");
    expect(levels.map((l) => [l.id, l.no, l.added])).toEqual([
      ["t-1", 3, "2026-12-01"],
      ["t-new", 6, "2026-12-21"],
      ["t-2", 5, "2026-12-01"],
      ["t-3", 1, "2026-12-01"],
      ["m-1", 1, "2026-12-01"],
    ]);
  });
});

describe("dataFiles", () => {
  it("gives each level its body and the next one of its type", () => {
    const out = dataFiles(stamp(files, "2026-12-21"));
    const next = (id: string) =>
      JSON.parse(out.get(`data/levels/${id}.json`) ?? "").next;
    expect(["t-1", "t-3", "m-1"].map(next)).toEqual([
      "t-new",
      undefined,
      undefined,
    ]);
  });

  it("keeps types apart that the registry does not know yet", () => {
    const fresh = [
      file("a-1", "new-a", "easy", 1),
      file("a-2", "new-a", "medium", 2),
      file("b-1", "new-b", "easy", 1),
      file("b-2", "new-b", "medium", 2),
    ];
    const out = dataFiles(stamp(fresh, "2026-12-21"));
    const next = (id: string) =>
      JSON.parse(out.get(`data/levels/${id}.json`) ?? "").next;
    expect(["a-1", "a-2", "b-1", "b-2"].map(next)).toEqual([
      "a-2",
      undefined,
      "b-2",
      undefined,
    ]);
  });

  it("lists every real level, without its board", () => {
    const levels = stamp(
      readLevelFiles(ROOT).map((l) => l.file),
      "2026-12-21",
    );
    const lists = [...dataFiles(levels)]
      .filter(([path]) => path.startsWith("data/types/"))
      .map(([, text]) => JSON.parse(text));
    expect(lists.flat()).toHaveLength(levels.length);
    for (const entry of lists.flat()) {
      const { timeLimit: _, ...rest } = entry; // only on a timed level
      expect(Object.keys(rest).sort()).toEqual([
        "added",
        "difficulty",
        "guess",
        "id",
        "no",
        "type",
      ]);
    }
  });
});
