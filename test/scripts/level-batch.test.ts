import { describe, expect, it } from "vitest";
import { boardHash, planBatch } from "../../scripts/level-batch.ts";

const TYPE = "lights"; // allows every band for every board

/** Another board for each number from 1 to 255. */
const board = (n: number) => ({
  w: 8,
  h: 1,
  start: [
    n
      .toString(2)
      .padStart(8, "0")
      .replace(/./g, (c) => ".*"[+c]),
  ],
  target: ["........"],
});
const level = (n: number, more = {}) => ({
  id: `gen-${TYPE}-${String(n).padStart(4, "0")}`,
  type: TYPE,
  effort: n,
  credit: { name: "Test" },
  data: board(n),
  ...more,
});
const batch = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => level(from + i));

const plan = (more: Partial<Parameters<typeof planBatch>[0]>) =>
  planBatch({
    levels: [],
    earlier: [],
    handMadeKeys: new Map(),
    seed: TYPE,
    ...more,
  });

describe("planBatch", () => {
  it("mixes the bands: 4, 10 and 6 of every 20 numbers", () => {
    const { rows } = plan({ levels: batch(1, 100) });
    expect(rows.map((row) => row.no)).toEqual(
      Array.from({ length: 100 }, (_, i) => 101 + i),
    );
    for (let i = 0; i < 100; i += 20) {
      const run = rows.slice(i, i + 20).map((row) => row.difficulty);
      expect(
        ["easy", "medium", "hard"].map(
          (band) => run.filter((b) => b === band).length,
        ),
      ).toEqual([4, 10, 6]);
    }
  });

  it("ranks a second batch among the first, which stays as it is", () => {
    const first = plan({ levels: batch(101, 120) }).rows;
    // All easier than the first batch, so the first would now rank higher.
    const { rows, skipped, refused } = plan({
      levels: batch(1, 20),
      earlier: first,
    });
    expect(rows.map((row) => row.no)).toEqual(
      Array.from({ length: 20 }, (_, i) => 121 + i),
    );
    expect(rows.map((row) => row.id).sort()).toEqual(
      batch(1, 20).map((l) => l.id),
    );
    expect([skipped, refused]).toEqual([[], []]);
    // The lowest 20 of 40: a fifth of all is easy, none is hard.
    const bands = rows.map((row) => row.difficulty);
    expect(bands.filter((b) => b === "easy")).toHaveLength(8);
    expect(bands).not.toContain("hard");
  });

  it("refuses a board or an id that is taken, and names it", () => {
    // The same board, whatever the order of its keys.
    const { w, h, start, target } = board(1);
    const handMade = boardHash(TYPE, { target, start, h, w }) ?? "";
    const { rows, refused } = plan({
      levels: [
        level(1),
        level(2),
        level(3, { data: board(33) }),
        level(4),
        level(5, { data: board(4) }),
      ],
      earlier: plan({ levels: [level(3), level(9, { data: board(2) })] }).rows,
      handMadeKeys: new Map([[handMade, "l-e01"]]),
    });
    expect(rows.map((row) => row.id)).toEqual(["gen-lights-0004"]);
    expect(refused).toEqual([
      {
        id: "gen-lights-0001",
        reason: "the same board as the hand-made level l-e01",
      },
      { id: "gen-lights-0002", reason: "the same board as gen-lights-0009" },
      { id: "gen-lights-0003", reason: "its id is there with another board" },
      { id: "gen-lights-0005", reason: "the same board as gen-lights-0004" },
    ]);
  });

  it("skips a level that is there with the same id and board", () => {
    const earlier = plan({ levels: batch(1, 6) }).rows;
    const { rows, skipped, refused } = plan({ levels: batch(1, 7), earlier });
    expect(skipped).toEqual(batch(1, 6).map((l) => l.id));
    expect(rows.map((row) => [row.id, row.no])).toEqual([
      ["gen-lights-0007", 107],
    ]);
    expect(refused).toEqual([]);
  });

  it("keeps the mark of a super hard level, and ranks the others as ever", () => {
    const levels = batch(1, 20);
    const bands = (rows: ReturnType<typeof plan>["rows"]) =>
      new Map(rows.map((row) => [row.id, row.difficulty]));
    const ranks = bands(plan({ levels }).rows);
    const { rows, refused } = plan({
      levels: [
        ...levels.slice(0, 18),
        level(19, { difficulty: "superhard" }),
        level(20, { difficulty: "superhard" }),
      ],
    });
    expect(refused).toEqual([]);
    expect(rows).toHaveLength(20);
    expect(bands(rows)).toEqual(
      new Map([
        ...ranks,
        ["gen-lights-0019", "superhard"],
        ["gen-lights-0020", "superhard"],
      ]),
    );
  });

  it("refuses a super hard level that does not rank as hard", () => {
    const { rows, refused } = plan({
      levels: [level(1, { difficulty: "superhard" }), ...batch(2, 20)],
    });
    expect(rows).toHaveLength(19);
    expect(refused).toEqual([
      {
        id: "gen-lights-0001",
        reason: "marked super hard, but its effort ranks it easy",
      },
    ]);
  });

  it("keeps the mark of a super hard level in a second batch", () => {
    const { rows, refused } = plan({
      levels: [...batch(21, 39), level(40, { difficulty: "superhard" })],
      earlier: plan({ levels: batch(1, 20) }).rows,
    });
    expect(refused).toEqual([]);
    expect(rows).toHaveLength(20);
    const marked = rows.filter((row) => row.difficulty === "superhard");
    expect(marked.map((row) => row.id)).toEqual(["gen-lights-0040"]);
  });
});
