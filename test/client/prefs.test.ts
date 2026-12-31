import { expect, it } from "vitest";
import { offered, parsePrefs } from "../../src/client/store/prefs.ts";

const DEFAULTS = {
  hideTimer: false,
  lessMotion: false,
  noVibration: false,
  hideStats: false,
  quickHint: false,
  only3d: false,
  hideWays: false,
  hideAir: false,
  superhard: true,
  difficulties: ["easy", "medium", "hard"],
};

it("is all off but super hard when unset, blocked or unreadable", () => {
  for (const text of [null, undefined, "", "{", "null", "7", '"x"', "[]"]) {
    expect(parsePrefs(text), String(text)).toEqual(DEFAULTS);
  }
});

it("turns on only what says true", () => {
  expect(
    parsePrefs('{"lessMotion":true,"hideTimer":1,"quickHint":"true","x":true}'),
  ).toEqual({ ...DEFAULTS, lessMotion: true });
});

it("shows the known difficulties that were kept, in order; without one, all", () => {
  const shown = (kept: unknown) =>
    parsePrefs(JSON.stringify({ difficulties: kept })).difficulties;
  expect(shown(["medium", "easy", "easy"])).toEqual(["easy", "medium"]);
  expect(shown(["hard", "odd", 1])).toEqual(["hard"]);
  for (const kept of [[], ["odd"], "easy", null, { easy: true }]) {
    expect(shown(kept), JSON.stringify(kept)).toEqual(DEFAULTS.difficulties);
  }
});

it("turns super hard off only for what says false", () => {
  for (const kept of [
    {},
    { superhard: true },
    { superhard: 0 },
    { superhard: null },
  ]) {
    expect(parsePrefs(JSON.stringify(kept)), JSON.stringify(kept)).toEqual(
      DEFAULTS,
    );
  }
  expect(parsePrefs('{"superhard":false}')).toEqual({
    ...DEFAULTS,
    superhard: false,
  });
});

it("offers super hard unless the player turned it off, after the ones shown", () => {
  const offers = (kept: unknown) => offered(parsePrefs(JSON.stringify(kept)));
  expect(offered(parsePrefs(null))).toEqual([
    "easy",
    "medium",
    "hard",
    "superhard",
  ]);
  expect(offers({ superhard: false })).toEqual(["easy", "medium", "hard"]);
  expect(offers({ difficulties: ["hard", "easy"] })).toEqual([
    "easy",
    "hard",
    "superhard",
  ]);
});
