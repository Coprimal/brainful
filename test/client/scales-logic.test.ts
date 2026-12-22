import { describe, expect, it } from "vitest";
import e01 from "../../levels/scales/w-e01.json";
import h01 from "../../levels/scales/w-h01.json";
import m01 from "../../levels/scales/w-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  DEMO_PLACE,
  RULES,
  TEXT,
} from "../../src/client/types/scales/guide-data.ts";
import {
  dropAt,
  nextHint,
  type Play,
  pictureOf,
  put,
  reviewPlay,
  type ScalesData,
  slotOf,
  startOf,
  submissionOf,
} from "../../src/client/types/scales/logic.ts";
import { check } from "../../src/core/types/scales-sim.ts";
import { complete } from "../../src/core/types/scales-solve.ts";

const LEVELS = [e01, m01, h01].map(
  (l) => [l.id, l.data as ScalesData] as const,
);
const known = (d: ScalesData) => () => complete(d, []) as never;
const L = (scale: number) => ({ scale, pan: "L" as const });
const R = (scale: number) => ({ scale, pan: "R" as const });

/** Presses Hint until the scales are level; the kinds of the hints given. */
function hintAll(d: ScalesData, from: Play, budget?: number) {
  const kinds: string[] = [];
  let play = from;
  while (!submissionOf(d, play)) {
    const hint = nextHint(d, play, known(d), budget);
    expect(hint).not.toBeNull();
    expect(kinds.length).toBeLessThan(30);
    if (!hint) break;
    kinds.push(hint.kind);
    play = hint.play;
  }
  expect(check(d, play.place).ok).toBe(true);
  return kinds;
}

describe("scales: hints", () => {
  it.each(LEVELS)("%s: level the scales from the start", (_id, d) => {
    const all = d.pool.map(() => "place");
    expect(hintAll(d, startOf(d))).toEqual(all);
    // Without steps to search, the known solution leads.
    expect(hintAll(d, startOf(d), 0)).toEqual(all);
  });

  it("keep a right placement that is not the known one", () => {
    // The two scales are alike, and so are the two weights.
    const d: ScalesData = {
      scales: [
        { left: [5], right: [2] },
        { left: [5], right: [2] },
      ],
      pool: [3, 3],
    };
    expect(complete(d, [])).toEqual([R(0), R(1)]);
    const play = put(startOf(d), 0, R(1));
    expect(hintAll(d, play)).toEqual(["place"]);
    expect(hintAll(d, play, 0)).toEqual(["place"]);
  });

  it("take off the weight in the way, and blame none when there are more", () => {
    const d = m01.data as ScalesData;
    const one = put(put(startOf(d), 3, L(1)), 0, L(0));
    expect(nextHint(d, one, known(d))).toMatchObject({ kind: "back", k: 0 });
    expect(nextHint(d, one, known(d), 0)).toMatchObject({ kind: "other" });
    const two = put(put(put(startOf(d), 0, L(0)), 1, R(1)), 3, L(1));
    expect(nextHint(d, two, known(d))).toMatchObject({ kind: "other", k: 3 });
    for (const from of [one, two]) {
      hintAll(d, from);
      hintAll(d, from, 0);
    }
  });
});

describe("scales: picture", () => {
  it("leans to the heavier side, and shows when it is level", () => {
    const d = e01.data as ScalesData;
    const lean = (play: Play) => pictureOf(d, play).scales[0]?.lean ?? 0;
    expect(lean(startOf(d))).toBeLessThan(0);
    const five = put(startOf(d), 0, R(0));
    expect(lean(five)).toBeGreaterThan(0);
    const done = put(put(five, 1, L(0)), 2, R(0));
    expect(pictureOf(d, done).scales[0]).toMatchObject({
      level: true,
      lean: 0,
    });
  });
});

describe("scales: review", () => {
  it("shows only a board with every scale level", () => {
    for (const [, d] of LEVELS) {
      const place = complete(d, []) as Play["place"];
      expect(reviewPlay(d, { place }).place).toEqual(place);
      const gaps = place.map(() => null);
      for (const s of [
        null,
        "x",
        {},
        { place: place.slice(1) },
        { place: gaps },
      ])
        expect(reviewPlay(d, s)).toEqual(startOf(d));
    }
  });
});

describe("scales: guide", () => {
  it("is a legal play that ends solved", () => {
    expect(DEMO_PLACE && check(DEMO, DEMO_PLACE.place).ok).toBe(true);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});

describe("scales: a weight under a finger", () => {
  // The board shows a weight held by touch 1.05 above the finger.
  const byTouch = (d: ScalesData, x: number, y: number) =>
    dropAt(d, { x, y: y - 1.05 }, { x, y });

  it.each(LEVELS)("%s: lands where the finger leads it", (_id, d) => {
    const slot = slotOf(d, 0);
    expect(byTouch(d, slot.x, slot.y)).toBeNull();
    d.scales.forEach((_, scale) => {
      const { L: left, R: right } = pictureOf(d, startOf(d)).scales[scale] ?? {
        L: slot,
        R: slot,
      };
      for (const [at, spot] of [
        [left, L(scale)],
        [right, R(scale)],
      ] as const) {
        // Straight across from the other pan, and set down on the pan's top.
        expect(byTouch(d, at.x, at.y - 0.45)).toEqual(spot);
        expect(byTouch(d, at.x, at.y - 0.45 + 1.05)).toEqual(spot);
      }
    });
  });
});
