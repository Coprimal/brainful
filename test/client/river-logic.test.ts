import { describe, expect, it } from "vitest";
import e01 from "../../levels/river/v-e01.json";
import h01 from "../../levels/river/v-h01.json";
import m01 from "../../levels/river/v-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  DEMO_TRIPS,
  RULES,
  STATES,
  TEXT,
} from "../../src/client/types/river/guide-data.ts";
import {
  arrowAt,
  board,
  go,
  type Kind,
  layoutOf,
  leftBehind,
  nextHint,
  type Play,
  picturesOf,
  placeOf,
  type RiverData,
  reviewPlay,
  scenesOf,
  startOf,
  submissionOf,
  targetAt,
} from "../../src/client/types/river/logic.ts";
import { check } from "../../src/core/types/river-sim.ts";
import { shortest } from "../../src/core/types/river-solve.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data as RiverData] as const);
const easy = e01.data as RiverData;

/** Gets `who` in or out and rows. */
function trip(d: RiverData, from: Play, ...who: Kind[]): Play {
  let play = from;
  for (const k of who) play = board(d, play, k) as Play;
  const next = go(d, play);
  if (typeof next === "string") throw new Error(next);
  return next;
}

function hintAll(d: RiverData, from: Play) {
  let play = from;
  for (let i = 0; i < 20 && !submissionOf(d, play); i++)
    play = nextHint(d, play) ?? play;
  expect(check(d, submissionOf(d, play)?.trips ?? []).ok).toBe(true);
  return play.trips.length;
}

describe("river: hints", () => {
  it.each(LEVELS)("%s: bring everyone across from the start", (_id, d) => {
    expect(hintAll(d, startOf(d))).toBe(shortest(d)?.length);
  });

  it("go on from a way that led nowhere, whoever sits in the boat", () => {
    const d = h01.data as RiverData;
    const lost = trip(d, startOf(d), "wolf", "goat");
    const back = trip(d, lost, "wolf");
    hintAll(d, board(d, back, "child") as Play);
  });
});

describe("river: the boat", () => {
  it("takes who is on its bank, up to its seats", () => {
    const start = startOf(easy);
    expect(start.aboard).toEqual(["man"]);
    const one = board(easy, start, "dog") as Play;
    expect(board(easy, one, "cat")).toBe("full");
    expect(board(easy, board(easy, one, "dog") as Play, "cat")).toMatchObject({
      aboard: ["man", "cat"],
    });
    expect(board(easy, trip(easy, start, "dog"), "cat")).toBe("not-here");
  });

  it("does not leave without a rower, nor leave an unsafe pair", () => {
    const start = startOf(easy);
    expect(go(easy, { ...start, aboard: ["dog"] })).toBe("no-rower");
    expect(go(easy, start)).toBe("unsafe");
    expect(leftBehind(easy, start)).toEqual(["dog", "cat"]);
  });

  it("lands: everyone stays seated until they are tapped", () => {
    const over = trip(easy, startOf(easy), "dog");
    expect(over).toMatchObject({
      aboard: ["man", "dog"],
      trips: [["man", "dog"]],
    });
    expect(over.at.boat).toBe(1);
    const off = board(easy, over, "dog") as Play;
    expect(off).toMatchObject({ at: over.at, aboard: ["man"] });
    // Whoever is not tapped rows back too.
    expect(trip(easy, over).at).toEqual(startOf(easy).at);
    expect(trip(easy, off).at.far).toBe(over.at.far & ~1);
  });
});

describe("river: pictures", () => {
  it.each(LEVELS)("%s: end where the play ends", (_id, d) => {
    const trips = shortest(d) ?? [];
    const scenes = scenesOf(d, trips);
    const done = reviewPlay(d, { trips });
    expect(scenes.at(-1)).toEqual({ at: done.at, aboard: [] });
    expect(scenes.length).toBeGreaterThan(trips.length);
  });

  it("of a rower alone are just the landing, with nothing shown twice", () => {
    const over = trip(easy, startOf(easy), "dog");
    const off = board(easy, over, "dog") as Play;
    const { at, aboard } = trip(easy, off);
    expect(picturesOf(easy, off, ["man"])).toEqual([{ at, aboard }]);
    // Seats stay as they were taken, and end where `go` ends.
    const start = { ...startOf(easy), aboard: ["dog", "man"] as Kind[] };
    const seen = picturesOf(easy, start, ["man", "dog"]);
    expect(seen.map((s) => s.aboard)).toEqual([["dog", "man"]]);
  });

  it("show the start for a submission that is none", () => {
    for (const bad of [null, {}, { trips: [null] }, { trips: [["man"]] }])
      expect(reviewPlay(easy, bad)).toEqual(startOf(easy));
  });

  it.each(LEVELS)("%s: a press finds who is there, and the arrow", (_i, d) => {
    const over = nextHint(d, startOf(d)) as Play;
    for (const l of [layoutOf(d, false), layoutOf(d, true)])
      for (const play of [startOf(d), over]) {
        for (const k of d.who)
          expect(targetAt(l, play, placeOf(l, play, k))).toBe(k);
        expect(targetAt(l, play, arrowAt(l, play.at.boat))).toBe("go");
      }
  });
});

describe("river: guide", () => {
  it("plays a legal way that ends with everyone across", () => {
    expect(new Set(STATES).size).toBe(STATES.length);
    expect(check(DEMO, DEMO_TRIPS?.trips ?? []).ok).toBe(true);
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
