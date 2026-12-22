import { describe, expect, it } from "vitest";
import e01 from "../../levels/patch/c-e01.json";
import h01 from "../../levels/patch/c-h01.json";
import m01 from "../../levels/patch/c-m01.json";
import {
  fitOver,
  nearestFit,
  type Play,
  placesOf,
  put,
  startOf,
  turn,
} from "../../src/client/board/pieces.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  DEMO_PLACE,
  RULES,
  TEXT,
} from "../../src/client/types/patch/guide-data.ts";
import {
  nextHint,
  reviewPlay,
  submissionOf,
} from "../../src/client/types/patch/logic.ts";
import { check, type PatchData } from "../../src/core/types/patch-sim.ts";
import { complete } from "../../src/core/types/patch-solve.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data as PatchData] as const);
const full = (d: PatchData) => complete(d, []) as { rot: number }[];
const known = (d: PatchData) => () => complete(d, []) as never;

/** Presses Hint until the board is full; the kinds of the hints given. */
function hintAll(d: PatchData, from: Play, budget?: number) {
  const kinds: string[] = [];
  let play = from;
  while (!submissionOf(play)) {
    const hint = nextHint(d, play, known(d), budget);
    expect(hint).not.toBeNull();
    expect(kinds.length).toBeLessThan(30);
    if (!hint) break;
    kinds.push(hint.kind);
    play = hint.play;
  }
  expect(check(d, placesOf(play) as never).ok).toBe(true);
  return kinds;
}

describe("shapes: placing", () => {
  const d: PatchData = {
    rows: ["###", "###"],
    pieces: [["##"], ["##", "##"]],
  };

  it("snaps to the nearest place that fits, and only near by", () => {
    const play = startOf(d);
    expect(nearestFit(d, play, 1, { x: 0.4, y: 0.3 })).toEqual({ x: 0, y: 0 });
    expect(nearestFit(d, play, 1, { x: 1.7, y: 0 })).toEqual({ x: 1, y: 0 });
    expect(nearestFit(d, play, 1, { x: 2, y: 0 })).toBeNull();
    const taken = put(play, 0, { x: 0, y: 0 });
    expect(nearestFit(d, taken, 1, { x: 0.4, y: 0 })).toBeNull();
  });

  it("covers the tapped cell with the picked piece", () => {
    expect(fitOver(d, startOf(d), 1, [2, 1])).toEqual({ x: 1, y: 0 });
  });

  it("sends a turned piece back to the tray when it no longer fits", () => {
    const top = put(startOf(d), 0, { x: 0, y: 0 });
    expect(turn(d, top, 0).items[0]).toEqual({ turns: 1, at: { x: 0, y: 0 } });
    const low = put(startOf(d), 0, { x: 0, y: 1 });
    expect(turn(d, low, 0).items[0]).toEqual({ turns: 1, at: null });
    expect(turn(d, low, 0).order).toEqual([]);
  });
});

describe("shapes: hints", () => {
  it.each(LEVELS)("%s: fill the shape from the start", (_id, d) => {
    expect(hintAll(d, startOf(d))).toEqual(d.pieces.map(() => "place"));
  });

  it("keep a right placement that is not the known one", () => {
    // Two squares: either may lie on either side.
    const d: PatchData = {
      rows: ["####", "####", "##.."],
      pieces: [["##", "##"], ["##", "##"], ["##"]],
    };
    const now = complete(d, []) as { x: number; y: number }[];
    const other = { x: now[1]?.x ?? 0, y: now[1]?.y ?? 0 };
    const play = put(startOf(d), 0, other);
    expect(hintAll(d, play)).toEqual(["place", "place"]);
    // The same when the search has no steps left to tell.
    expect(hintAll(d, play, 0)).toEqual(["place", "place"]);
  });

  it("blame no piece when several are in the way", () => {
    const d: PatchData = {
      rows: ["########", "#......#"],
      pieces: [["##"], ["##"], ["##"], ["##"], ["##"]],
    };
    // Two pieces leave the lower ends bare; the last one is right.
    let play = put(startOf(d), 0, { x: 0, y: 0 });
    play = put(play, 1, { x: 6, y: 0 });
    play = put(play, 2, { x: 3, y: 0 });
    expect(nextHint(d, play, known(d))).toMatchObject({ kind: "other", k: 2 });
    hintAll(d, play);
  });

  it.each(LEVELS)("%s: without steps, follow the known solution", (_id, d) => {
    expect(hintAll(d, startOf(d), 0)).toEqual(d.pieces.map(() => "place"));
  });

  it("take off the piece in the way, then fill the shape", () => {
    const d = e01.data as PatchData;
    // The square in the middle leaves cells on both sides that nothing fills.
    const wrong = put(startOf(d), 1, { x: 1, y: 1 });
    const kinds = hintAll(d, wrong);
    expect(kinds[0]).toBe("back");
    expect(kinds.slice(1)).toEqual(["place", "place", "place"]);
    // Not called wrong when the search could not tell.
    expect(hintAll(d, wrong, 0)[0]).toBe("other");
  });
});

describe("shapes: review", () => {
  it("shows only a board that fills the shape", () => {
    for (const [, d] of LEVELS) {
      const place = full(d);
      expect(placesOf(reviewPlay(d, { place }))).toEqual(place);
      const short = place.slice(1);
      for (const s of [
        null,
        "x",
        {},
        { place: short },
        { place: "1" },
        { place: d.pieces.map(() => null) },
      ])
        expect(reviewPlay(d, s)).toEqual(startOf(d));
    }
  });
});

describe("shapes: guide", () => {
  it("is a legal play that ends solved", () => {
    expect(DEMO_PLACE && check(DEMO, DEMO_PLACE.place).ok).toBe(true);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
