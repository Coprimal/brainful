import { expect, it } from "vitest";
import { parsePrefs } from "../../src/client/store/prefs.ts";

const OFF = {
  hideTimer: false,
  lessMotion: false,
  noVibration: false,
  hideStats: false,
  quickHint: false,
  only3d: false,
  hideWays: false,
  hideAir: false,
  difficulties: ["easy", "medium", "hard"],
};

it("is all off when unset, blocked or unreadable", () => {
  for (const text of [null, undefined, "", "{", "null", "7", '"x"', "[]"]) {
    expect(parsePrefs(text), String(text)).toEqual(OFF);
  }
});

it("turns on only what says true", () => {
  expect(
    parsePrefs('{"lessMotion":true,"hideTimer":1,"quickHint":"true","x":true}'),
  ).toEqual({ ...OFF, lessMotion: true });
});

it("shows the known difficulties that were kept, in order; without one, all", () => {
  const shown = (kept: unknown) =>
    parsePrefs(JSON.stringify({ difficulties: kept })).difficulties;
  expect(shown(["medium", "easy", "easy"])).toEqual(["easy", "medium"]);
  expect(shown(["hard", "odd", 1])).toEqual(["hard"]);
  for (const kept of [[], ["odd"], "easy", null, { easy: true }]) {
    expect(shown(kept), JSON.stringify(kept)).toEqual(OFF.difficulties);
  }
});
