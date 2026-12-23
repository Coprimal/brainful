import { describe, expect, it } from "vitest";
import {
  blank,
  canStep,
  clear,
  type Doc,
  marksOf,
  press,
  randomize,
  randomPath,
  read,
  resize,
  secondPath,
  step,
  suggestMark,
  toData,
  toggleMark,
  toggleWall,
} from "../../src/client/types/trail/edit.ts";
import type { Level } from "../../src/core/level.ts";
import {
  another,
  schema,
  type TrailData,
  unique,
  verify,
} from "../../src/core/types/trail.ts";

/** A document from a picture: each letter is a step of the path, in order. */
function docOf(rows: string[], more: Partial<Doc> = {}): Doc {
  const path = rows
    .flatMap((row, y) => [...row].map((c, x) => ({ c, x, y })))
    .filter(({ c }) => c !== ".")
    .sort((a, b) => (a.c < b.c ? -1 : 1))
    .map(({ x, y }): [number, number] => [x, y]);
  const [w, h] = [rows[0]?.length ?? 0, rows.length];
  return { v: 1, w, h, path, marks: [], walls: [], ...more };
}

const at = (x: number, y: number) => ({ x, y });
const right = (x: number, y: number) => ({ x, y, side: "r" as const });
const down = (x: number, y: number) => ({ x, y, side: "d" as const });

const SNAKE = ["abc", "fed", "ghi"];
const HALF = ["ab.", "dc.", "e.."];

function levelOf(doc: Doc) {
  const found = toData(doc);
  if (!("data" in found)) throw new Error("no level");
  return { data: found.data as TrailData, solution: found.solution };
}

/** The same numbers on each run (mulberry32). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const SIDES = [3, 4, 5, 6, 7, 8];
const SIZES = SIDES.flatMap((w) => SIDES.map((h) => [w, h] as const));

describe("a finished line", () => {
  it("gives the level it solves", () => {
    const { data, solution } = levelOf(
      docOf(SNAKE, { marks: [4], walls: [down(0, 0)] }),
    );
    expect(data).toEqual({
      w: 3,
      h: 3,
      clues: [
        { x: 0, y: 0, n: 1 },
        { x: 1, y: 1, n: 2 },
        { x: 2, y: 2, n: 3 },
      ],
      walls: [down(0, 0)],
    });
    expect(schema.safeParse(data).success).toBe(true);
    expect(verify({ data } as Level, solution)).toEqual({ ok: true });
    expect(levelOf(docOf(SNAKE)).data).not.toHaveProperty("walls");
  });

  it("is no level before it reached every cell", () => {
    expect(toData(blank())).toEqual({
      problems: [{ text: expect.anything() }],
    });
    expect(toData(docOf(HALF))).toEqual({
      problems: [
        {
          text: expect.anything(),
          cells: [at(2, 0), at(2, 1), at(1, 2), at(2, 2)],
        },
      ],
    });
  });
});

describe("a stored document", () => {
  it("is read back, without what does not belong to it", () => {
    const doc = docOf(HALF, { marks: [1, 4], walls: [right(1, 0)] });
    for (const good of [blank(), docOf(["a..", "...", "..."]), doc]) {
      expect(read({ ...good, more: 1 })).toStrictEqual(good);
    }
    const walls = [{ ...right(1, 0), more: 1 }];
    expect(read({ ...doc, walls })).toStrictEqual(doc);
  });

  it("is refused when it is broken", () => {
    const doc = docOf(HALF);
    const broken: unknown[] = [
      null,
      [doc],
      { ...doc, v: 2 },
      { ...doc, w: "3" },
      { ...doc, w: 2 },
      { ...doc, h: 9 },
      ...[
        undefined,
        "ab",
        [null],
        [[3, 0]],
        [["0", 0]],
        [[{ toString: 1 }, 0]], // cannot even become text
        [[0, 0, 0]],
        [at(0, 0)],
        [[0, 0], null],
        [
          [0, 0],
          [0, 0],
        ],
        [
          [0, 0],
          [1, 1],
        ],
        [
          [0, 0],
          [-1, 0],
        ],
        [
          [0, 0],
          [1, 0],
          [0, 0],
        ],
      ].map((path) => ({ ...doc, path })),
      ...[undefined, 1, [0], [5], [1.5], ["1"], [1, 1], [2, 1]].map(
        (marks) => ({ ...doc, marks }),
      ),
      ...[
        undefined,
        {},
        [null],
        [right(2, 0)],
        [down(0, 2)],
        [{ x: 1, y: 0, side: "l" }],
        [right(1, 0), right(1, 0)],
        [right(0, 0)], // the path crosses it
      ].map((walls) => ({ ...doc, walls })),
    ];
    for (const raw of broken) {
      expect(read(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it("stays small, however much is on it", () => {
    let doc = randomize(resize(blank(), 8, 8), seeded(1));
    for (let i = 0; i < 64; i++) {
      doc = toggleMark(doc, i);
      doc = toggleWall(doc, right(i % 8, Math.floor(i / 8)));
      doc = toggleWall(doc, down(i % 8, Math.floor(i / 8)));
    }
    expect(doc.marks).toHaveLength(62);
    expect(doc.walls).toHaveLength(112 - 63);
    expect(JSON.stringify(doc).length).toBeLessThan(12_000);
    expect(read(doc)).toEqual(doc);
  });
});

describe("drawing", () => {
  it("starts anywhere, and only a press moves the start", () => {
    const empty = docOf(["...", "...", "..."]);
    expect(step(empty, at(1, 1))).toBe(empty);
    expect(press(empty, at(3, 0))).toBe(empty);
    const start = press(empty, at(1, 1));
    expect(start).toEqual(docOf(["...", ".a.", "..."]));
    expect(marksOf(start)).toEqual([0]);
    expect(step(start, at(2, 2))).toBe(start);
    expect(press(start, at(2, 2))).toEqual(docOf(["...", "...", "..a"]));
    expect(press(start, at(2, 1))).toEqual(docOf(["...", ".ab", "..."]));
  });

  it("goes to a free neighbour with no wall between, or back", () => {
    const doc = docOf(HALF, { marks: [2, 3], walls: [right(0, 2)] });
    const same = [at(0, 2), at(1, 2), at(2, 2), at(-1, 2), at(0, 3)];
    for (const cell of same) {
      expect(press(doc, cell)).toBe(doc);
      expect(canStep(doc, cell)).toBe(false);
    }
    const open = toggleWall(doc, right(0, 2));
    expect(canStep(open, at(1, 2))).toBe(true);
    expect(step(open, at(1, 2)).path).toEqual([...doc.path, [1, 2]]);
    expect(canStep(doc, at(0, 1))).toBe(true);
    expect(canStep(doc, at(1, 1))).toBe(false);
  });

  it("drops the marks behind the end when it goes back", () => {
    const doc = docOf(HALF, { marks: [1, 3] });
    expect(marksOf(doc)).toEqual([0, 1, 3, 4]);
    expect(step(doc, at(0, 1))).toEqual(
      docOf(["ab.", "dc.", "..."], { marks: [1, 3] }),
    );
    expect(step(doc, at(1, 1))).toEqual(
      docOf(["ab.", ".c.", "..."], { marks: [1] }),
    );
    expect(marksOf(step(doc, at(1, 0)))).toEqual([0, 1]);
  });
});

describe("an edit", () => {
  const doc = docOf(HALF, { marks: [2], walls: [right(1, 0), down(1, 1)] });

  it("marks steps, never the ends", () => {
    expect(toggleMark(doc, 1).marks).toEqual([1, 2]);
    expect(toggleMark(doc, 2).marks).toEqual([]);
    for (const none of [-1, 0, 4, 5]) expect(toggleMark(doc, none)).toBe(doc);
  });

  it("switches a wall, but none that the path crosses", () => {
    expect(toggleWall(doc, right(1, 0)).walls).toEqual([down(1, 1)]);
    expect(toggleWall(doc, down(2, 0)).walls).toHaveLength(3);
    const refused = [right(0, 0), down(1, 0), right(0, 1), down(0, 1)];
    for (const wall of [...refused, right(2, 0), down(0, 2)]) {
      expect(toggleWall(doc, wall)).toBe(doc);
    }
  });

  it("cuts what a smaller board has no room for", () => {
    const big = docOf(["abcd", "hgfe", "ijkl"], {
      marks: [1, 2, 5],
      walls: [down(0, 0), right(2, 2), down(3, 1)],
    });
    const small = resize(big, 3, 3);
    expect(small).toEqual(
      docOf(["abc", "...", "..."], { marks: [1, 2], walls: [down(0, 0)] }),
    );
    expect(read(small)).toEqual(small);
    expect(resize(big, 4, 99)).toEqual({ ...big, h: 8 });
  });

  it("changes nothing in the older document, or gives it back", () => {
    const before = structuredClone(doc);
    expect(clear(doc)).toEqual(docOf(["...", "...", "..."]));
    expect(randomize(doc, seeded(1))).toMatchObject({ marks: [], walls: [] });
    expect(doc).toEqual(before);
    expect(resize(doc, 1, Number.NaN)).toBe(doc); // 3 is the least
    const empty = blank();
    expect(clear(empty)).toBe(empty);
  });
});

describe("a random line", () => {
  it("goes through every cell of every size", () => {
    for (const [w, h] of SIZES) {
      const random = seeded(w * 10 + h);
      for (let n = 0; n < 5; n++) {
        const path = randomPath(w, h, random);
        const doc: Doc = { v: 1, w, h, path, marks: [], walls: [] };
        const { data, solution } = levelOf(doc);
        expect(verify({ data } as Level, solution)).toEqual({ ok: true });
      }
    }
  });
});

describe("a second solution", () => {
  it("is a line through every cell of this board, or none", () => {
    const doc = docOf(SNAKE);
    const { path } = docOf(["afg", "beh", "cdi"]);
    expect(secondPath(doc, { path })).toEqual(path);
    const none = [null, 1, {}, { path: [] }, { path: docOf(HALF).path }];
    for (const raw of none) expect(secondPath(doc, raw)).toBeNull();
    expect(secondPath(blank(), { path })).toBeNull();
    const walled = toggleWall(doc, down(0, 0));
    expect(secondPath(walled, { path })).toBeNull();
  });

  it("puts the next number where the two part", () => {
    // They part from step 1 to 7, and on 9 and 10.
    const one = docOf(["abkj", "dcli", "efgh"]);
    expect(suggestMark(one, docOf(["afgh", "beli", "cdkj"]))).toBe(4);
    // They part from 1 to 4 and from 7 to 10. With a number on 2, one on 1, 3
    // or 4 would still allow the second line.
    const two = docOf(["abcd", "hgfe", "ijkl"]);
    const second = docOf(["ahij", "bgfk", "cdel"]);
    expect(suggestMark(two, second)).toBe(2);
    expect(suggestMark({ ...two, marks: [2] }, second)).toBe(8);
  });

  it("goes into the longest gap when none is known", () => {
    const snake = docOf(SNAKE);
    expect(suggestMark(snake, null)).toBe(4);
    expect(suggestMark({ ...snake, marks: [2] }, null)).toBe(5);
    // The same line has no stretch of its own.
    expect(suggestMark(snake, { path: snake.path })).toBe(4);
    const all = { ...snake, marks: [1, 2, 3, 4, 5, 6, 7] };
    expect(suggestMark(all, null)).toBeNull();
    expect(suggestMark(docOf(HALF), null)).toBeNull();
  });

  it("is gone after enough suggested numbers", () => {
    for (const seed of [1, 2, 3, 4]) {
      let board = randomize(resize(blank(), 6, 6), seeded(seed));
      for (let round = 0; round < 16; round++) {
        const { data, solution } = levelOf(board);
        const found = another(data, solution, 20_000);
        if (found === "unique") break;
        const known = found === "unknown" ? null : found.submission;
        const next = suggestMark(board, known);
        if (next === null) throw new Error("no step left");
        board = toggleMark(board, next);
      }
      expect(unique(levelOf(board).data), `seed ${seed}`).toBe("unique");
    }
  });
});
