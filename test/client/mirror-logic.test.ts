import { describe, expect, it } from "vitest";
import e01 from "../../levels/mirror/y-e01.json";
import h01 from "../../levels/mirror/y-h01.json";
import m01 from "../../levels/mirror/y-m01.json";
import {
  type Play,
  placesOf,
  put,
  startOf,
} from "../../src/client/board/pieces.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  END,
  END_LINES,
  NO,
  RULES,
  STEPS,
  TEXT,
  WAYS,
  YES,
} from "../../src/client/types/mirror/guide-data.ts";
import {
  drawnLines,
  endsOf,
  type MirrorData,
  nextHint,
  reviewPlay,
  stateOf,
  turnOn,
} from "../../src/client/types/mirror/logic.ts";
import { boardOf, check } from "../../src/core/types/mirror-sim.ts";
import { complete } from "../../src/core/types/mirror-solve.ts";

const LEVELS = [e01, m01, h01].map(
  (l) => [l.id, l.data as MirrorData] as const,
);
const known = (d: MirrorData) => () => complete(d, []) as never;
const start = (d: MirrorData) => startOf(boardOf(d));

/** Presses Hint until the board is solved; the kinds of the hints given. */
function hintAll(d: MirrorData, from: Play, budget?: number) {
  const kinds: string[] = [];
  let play = from;
  while (stateOf(d, play).is !== "solved") {
    const hint = nextHint(d, play, known(d), budget);
    expect(hint).not.toBeNull();
    // Each piece off once and on once, at most.
    expect(kinds.length).toBeLessThan(2 * d.pieces.length);
    if (!hint) break;
    kinds.push(hint.kind);
    play = hint.play;
  }
  expect(check(d, placesOf(play) as never).ok).toBe(true);
  return kinds;
}

const CORNERS: MirrorData = {
  w: 5,
  h: 5,
  pieces: [
    [".#", "##"],
    ["#.", "##"],
  ],
};

describe("symmetry: the board", () => {
  it("is solved by a line, and waits while there is none", () => {
    const one = put(start(CORNERS), 0, { x: 0, y: 0 });
    expect(stateOf(CORNERS, one).is).toBe("wait");
    expect(stateOf(CORNERS, put(one, 1, { x: 2, y: 1 })).is).toBe("wait");
    expect(stateOf(CORNERS, put(one, 1, { x: 3, y: 0 })).is).toBe("apart");
    const done = put(one, 1, { x: 2, y: 0 });
    expect(stateOf(CORNERS, done)).toEqual({
      is: "solved",
      submission: {
        place: [
          { rot: 0, x: 0, y: 0 },
          { rot: 0, x: 2, y: 0 },
        ],
      },
    });
    // Inside the board, though the shape lies at its edge.
    expect(drawnLines(CORNERS, done)).toEqual([[2, 0, 2, 2]]);
  });

  it("turns a placed piece on the spot, four turns ending where it began", () => {
    const d: MirrorData = { w: 6, h: 6, pieces: [["####"], ["##", "#."]] };
    let play = put(start(d), 0, { x: 1, y: 2 });
    for (let i = 0; i < 4; i++) {
      play = turnOn(boardOf(d), play, 0);
      expect(play.items[0]?.at).not.toBeNull();
    }
    expect(play.items[0]).toEqual({ turns: 4, at: { x: 1, y: 2 } });
  });

  it("moves a turned piece to the nearest room, else to the tray", () => {
    const d: MirrorData = { w: 6, h: 6, pieces: [["####"], ["##", "#."]] };
    const edge = turnOn(boardOf(d), put(start(d), 0, { x: 0, y: 0 }), 0);
    expect(edge.items[0]).toEqual({ turns: 1, at: { x: 1, y: 0 } });
    const full = { rows: ["##"], pieces: [["##"], ["#"]] };
    const lie = put(startOf(full), 0, { x: 0, y: 0 });
    expect(turnOn(full, lie, 0).items[0]).toEqual({ turns: 1, at: null });
  });

  it("draws a line through the middle, a little longer than the shape", () => {
    const cells = [
      [2, 2],
      [3, 2],
      [2, 3],
    ] as const;
    expect(endsOf(cells, "\\", [6, 6])).toEqual([1.55, 1.55, 4.45, 4.45]);
    expect(endsOf(cells, "/", [6, 6])).toEqual([1.55, 4.45, 4.45, 1.55]);
    expect(endsOf(cells, "-", [6, 6])).toEqual([1.55, 3, 4.45, 3]);
  });
});

describe("symmetry: hints", () => {
  it.each(LEVELS)("%s: solve it from the start", (_id, d) => {
    const all = d.pieces.map(() => "place");
    expect(hintAll(d, start(d))).toEqual(all);
    // Without steps, the known solution leads.
    expect(hintAll(d, start(d), 0)).toEqual(all);
  });

  it.each(LEVELS)("%s: solve it from any one placed piece", (_id, d) => {
    const set = boardOf(d);
    for (const k of d.pieces.keys())
      for (let turns = 0; turns < 4; turns++)
        for (const x of [0, 2, d.w - 2])
          for (const y of [0, 3]) {
            const play = put(startOf(set), k, { x, y }, turns);
            hintAll(d, play);
            hintAll(d, play, 0);
          }
  });

  it("take off the piece in the way, never put it back there", () => {
    const d = e01.data as MirrorData;
    // Both in place, but one too low: only the latest is in the way.
    let play = put(start(d), 0, { x: 1, y: 1 });
    play = put(play, 1, { x: 4, y: 2 });
    expect(stateOf(d, play).is).toBe("wait");
    expect(hintAll(d, play)).toEqual(["back", "place"]);
    // Not called wrong when the search could not tell.
    expect(hintAll(d, play, 0)[0]).toBe("other");
  });
});

describe("symmetry: review", () => {
  it("shows only a board with a mirror line", () => {
    for (const [, d] of LEVELS) {
      const place = complete(d, []) as object[];
      expect(placesOf(reviewPlay(d, { place }))).toEqual(place);
      for (const s of [
        null,
        "x",
        {},
        { place: place.slice(1) },
        { place: "1" },
        { place: d.pieces.map(() => null) },
      ])
        expect(reviewPlay(d, s)).toEqual(start(d));
    }
  });
});

describe("symmetry: guide", () => {
  it("is a legal play that ends solved, and needs every step", () => {
    expect(stateOf(DEMO, END).is).toBe("solved");
    expect(END_LINES).toHaveLength(1);
    // The turn is needed: as it lies, no place gives a line.
    const [first] = placesOf(END);
    if (!first) throw new Error("the first piece is not placed");
    const set = boardOf(DEMO);
    const one = put(startOf(set), 0, first);
    for (let x = 0; x < DEMO.w; x++)
      for (let y = 0; y < DEMO.h; y++)
        expect(stateOf(DEMO, put(one, 1, { x, y })).is).not.toBe("solved");
    expect(STEPS.filter((s) => s.does === "turn")).toHaveLength(1);
  });

  it("shows shapes with and without a line", () => {
    expect(YES.lines).toHaveLength(1);
    expect(NO.lines).toHaveLength(0);
    const slope = WAYS.map(({ lines: [l] }) =>
      l ? [l[0] === l[2], l[1] === l[3]] : null,
    );
    expect(slope).toEqual([
      [true, false],
      [false, true],
      [false, false],
    ]);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
