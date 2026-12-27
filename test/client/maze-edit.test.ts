import { describe, expect, it } from "vitest";
import {
  blank,
  clear,
  type Doc,
  paint,
  place,
  read,
  resize,
  toData,
  wayOut,
} from "../../src/client/types/maze/edit.ts";
import type { Level } from "../../src/core/level.ts";
import { schema, verify } from "../../src/core/types/maze.ts";

const docOf = (...rows: string[]): Doc => ({ v: 1, rows });
const at = (x: number, y: number) => ({ x, y });

/** The key is in a dead end, away from its door. */
const DETOUR = docOf("######", "#aSAE#", "######");

function levelOf(doc: Doc) {
  const found = toData(doc);
  if (!("data" in found)) throw new Error("no level");
  return found;
}

function problemsOf(doc: Doc) {
  const found = toData(doc);
  expect(found).not.toHaveProperty("data");
  if (!("problems" in found)) throw new Error("no problem");
  return found.problems;
}

describe("a finished map", () => {
  it("gives a level and a walk that solves it", () => {
    for (const doc of [blank(), DETOUR, resize(blank(), 16, 12)]) {
      const { data, solution, notes } = levelOf(doc);
      expect(data).toEqual({ rows: doc.rows });
      expect(schema.safeParse(data).success).toBe(true);
      expect(verify({ data } as Level, solution)).toEqual({ ok: true });
      expect(notes).toEqual([]);
    }
  });

  it("shows the way out, with the detour to a key", () => {
    expect(wayOut(DETOUR)).toEqual([
      at(2, 1),
      at(1, 1),
      at(2, 1),
      at(3, 1),
      at(4, 1),
    ]);
  });

  it("notes the keys that open nothing", () => {
    const { data, notes } = levelOf(docOf("#####", "#SbE#", "#A.a#", "#c..#"));
    expect(schema.safeParse(data).success).toBe(true);
    expect(notes).toEqual([
      { text: expect.anything(), cells: [at(2, 1), at(1, 3)] },
    ]);
  });
});

describe("a map that cannot be played", () => {
  it("marks the exit that cannot be reached", () => {
    const walled = docOf("#####", "#S#E#", "#####");
    const lockedIn = docOf("######", "#SAaE#", "######");
    expect(problemsOf(walled)).toEqual([
      { text: expect.anything(), cells: [at(3, 1)] },
    ]);
    expect(problemsOf(lockedIn)).toEqual([
      { text: expect.anything(), cells: [at(4, 1)] },
    ]);
    expect(wayOut(walled)).toBeNull();
  });

  it("marks each door without its key, and no other", () => {
    const doc = docOf("#######", "#SAaBE#", "#BC...#", "#######");
    expect(problemsOf(doc)).toEqual([
      {
        text: expect.anything(),
        cells: [at(4, 1), at(1, 2), at(2, 2)],
      },
    ]);
  });

  it("says that the start or the exit is missing", () => {
    const [noStart] = problemsOf(docOf("###", "#E#", "###"));
    const [noExit] = problemsOf(docOf("###", "#S#", "###"));
    expect(noStart?.text.en).toContain("no start");
    expect(noExit?.text.en).toContain("no exit");
  });

  it("is a problem too when the reason is none of these", () => {
    expect(problemsOf(docOf("#S?E"))).toHaveLength(1);
  });
});

describe("a stored map", () => {
  it("is read back, without what does not belong to it", () => {
    const docs = [
      blank(),
      DETOUR,
      docOf("...", "...", "..."),
      docOf("S.A", "A.D", "..E"),
      resize(blank(), 16, 12),
    ];
    for (const doc of docs) {
      expect(read({ ...doc, more: 1 })).toStrictEqual(doc);
    }
  });

  it("is refused when it is broken", () => {
    const broken: unknown[] = [
      undefined,
      null,
      1,
      "###",
      [blank()],
      {},
      { rows: blank().rows },
      { ...blank(), v: 2 },
      ...[
        undefined,
        null,
        "###",
        {},
        [],
        new Array(3),
        [null, "...", "..."],
        ["...", "...", 3],
        ["...", "...", ["...", "..."]],
        [{ toString: 1 }, "...", "..."], // cannot even become text
        ["...", "..."],
        ["..", "..", ".."],
        ["...", "..", "..."],
        ["", "", ""],
        ["...", ".x.", "..."],
        ["...", ".e.", "..."],
        ["...", ".1.", "..."], // a gate or an hourglass: not in the editor
        ["...", ".\n.", "..."],
        ["S..", "...", "..S"],
        ["E.E", "...", "..."],
        ["a..", ".a.", "..."],
        new Array(13).fill("..."),
        new Array(3).fill(".".repeat(17)),
      ].map((rows) => ({ v: 1, rows })),
    ];
    for (const raw of broken) {
      expect(read(raw), JSON.stringify(raw)).toBeNull();
    }
  });
});

describe("painting", () => {
  const doc = docOf("S.a", "#A.", "..E");

  it("goes over keys and doors, not over the start and the exit", () => {
    expect(paint(doc, at(1, 0), true)).toEqual(docOf("S#a", "#A.", "..E"));
    expect(paint(doc, at(2, 0), true)).toEqual(docOf("S.#", "#A.", "..E"));
    expect(paint(doc, at(1, 1), false)).toEqual(docOf("S.a", "#..", "..E"));
    for (const wall of [true, false]) {
      expect(paint(doc, at(0, 0), wall)).toBe(doc);
      expect(paint(doc, at(2, 2), wall)).toBe(doc);
    }
  });

  it("gives the same document back when nothing changes", () => {
    expect(paint(doc, at(0, 1), true)).toBe(doc);
    expect(paint(doc, at(1, 0), false)).toBe(doc);
    expect(paint(doc, at(3, 0), true)).toBe(doc);
  });
});

describe("placing", () => {
  const doc = docOf("S.a", "#AB", "..E");

  it("moves the start, the exit and a key, over anything else", () => {
    expect(place(doc, at(0, 1), "S")).toEqual(docOf("..a", "SAB", "..E"));
    expect(place(doc, at(2, 0), "E")).toEqual(docOf("S.E", "#AB", "..."));
    expect(place(doc, at(1, 1), "a")).toEqual(docOf("S..", "#aB", "..E"));
    expect(place(doc, at(2, 0), "b")).toEqual(docOf("S.b", "#AB", "..E"));
  });

  it("takes any number of the same door", () => {
    expect(place(doc, at(1, 0), "A")).toEqual(docOf("SAa", "#AB", "..E"));
  });

  it("takes the same key or door away", () => {
    expect(place(doc, at(2, 0), "a")).toEqual(docOf("S..", "#AB", "..E"));
    expect(place(doc, at(1, 1), "A")).toEqual(docOf("S.a", "#.B", "..E"));
  });

  it("is refused on the start and the exit, and off the map", () => {
    for (const what of ["E", "a", "b", "A"] as const) {
      expect(place(doc, at(0, 0), what)).toBeNull();
    }
    for (const what of ["S", "a", "b", "A"] as const) {
      expect(place(doc, at(2, 2), what)).toBeNull();
    }
    expect(place(doc, at(3, 0), "S")).toBeNull();
    expect(place(doc, at(0, -1), "a")).toBeNull();
  });

  it("changes nothing for a start or an exit that is there already", () => {
    expect(place(doc, at(0, 0), "S")).toBe(doc);
    expect(place(doc, at(2, 2), "E")).toBe(doc);
  });
});

describe("another size", () => {
  // Row 2 ends in two walls, column 3 too.
  const doc = docOf("#####", "#S.a#", "#..##", "#####");

  it("adds columns and rows inside the wall around", () => {
    expect(resize(doc, 7, 4)).toEqual(
      docOf("#######", "#S.a..#", "#..####", "#######"),
    );
    expect(resize(doc, 5, 6)).toEqual(
      docOf("#####", "#S.a#", "#..##", "#..##", "#..##", "#####"),
    );
  });

  it("takes them away there, with what is on them", () => {
    expect(resize(doc, 3, 3)).toEqual(docOf("###", "#S#", "###"));
    const small = resize(docOf("#####", "#E.S#", "#####"), 4, 3);
    expect(small).toEqual(docOf("####", "#E.#", "####"));
    expect(read(small)).toEqual(small);
    expect(problemsOf(small)).toHaveLength(1);
  });

  it("comes to the same by several at once or one by one", () => {
    let grown = doc;
    for (let i = 1; i <= 4; i++) grown = resize(grown, 5 + i, 4 + i);
    expect(resize(doc, 9, 8)).toEqual(grown);
    let shrunk = grown;
    for (let i = 1; i <= 4; i++) shrunk = resize(shrunk, 9 - i, 8 - i);
    expect(resize(grown, 5, 4)).toEqual(shrunk);
    expect(shrunk).toEqual(doc);
  });

  it("stays within the limits", () => {
    const big = resize(blank(), 99, 99);
    expect([big.rows[0]?.length, big.rows.length]).toEqual([16, 12]);
    expect(resize(big, 99, 99)).toBe(big);
    expect(resize(doc, 5, 4)).toBe(doc);
    expect(resize(doc, 5.5, Number.NaN)).toBe(doc);
    const least = resize(doc, 0, -1);
    expect(least.rows).toHaveLength(3);
    expect(resize(least, 1, 1)).toBe(least);
  });
});

describe("clearing", () => {
  it("leaves the wall around, the start and the exit", () => {
    expect(clear(docOf("S.a.", ".#A.", ".E..", "...."))).toEqual(
      docOf("S###", "#..#", "#E.#", "####"),
    );
    const empty = blank();
    expect(empty.rows.slice(0, 2)).toEqual(["#########", "#S......#"]);
    expect(empty.rows.slice(-2)).toEqual(["#......E#", "#########"]);
    expect(clear(empty)).toBe(empty);
  });

  it("brings a missing start or exit back, never onto the other", () => {
    const none = docOf("....", "....", "....", "....");
    expect(clear(none)).toEqual(docOf("####", "#S.#", "#.E#", "####"));
    expect(clear(docOf("...", ".E.", "...", "..."))).toEqual(
      docOf("###", "#E#", "#S#", "###"),
    );
    const full = docOf("###", "#E#", "###"); // no room for a start
    expect(clear(full)).toBe(full);
  });
});

it("never changes the older document", () => {
  const doc = docOf("S.a", "#AB", "..E");
  const before = structuredClone(doc);
  paint(doc, at(1, 0), true);
  place(doc, at(1, 0), "S");
  resize(doc, 5, 5);
  clear(doc);
  expect(doc).toEqual(before);
});
