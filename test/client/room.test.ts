import { describe, expect, it } from "vitest";
import { createHints, reviewMoves } from "../../src/client/board/room.ts";
import { checkRoom, type RoomGame } from "../../src/core/room.ts";

/**
 * Made up for the test: a line to 10, by steps or leaps of five. From 5 only a
 * leap goes on, so one from 1 to 4 ends between 6 and 9, where nothing wins.
 */
const line: RoomGame<number> = {
  start: 0,
  key: (at) => at,
  moves: (at) => [
    ...(at !== 5 && at < 9
      ? [{ letter: "s", state: at + 1, isUse: false }]
      : []),
    ...(at < 6 ? [{ letter: "L", state: at + 5, isUse: true }] : []),
  ],
  isWon: (at) => at === 10,
};

/** Presses Hint until it stays; the plays after each press. */
const press = (moves: string) => {
  const { next } = createHints(line);
  const all = [moves];
  for (let n = 0; n < 20; n++) {
    const now = next(all[all.length - 1] as string).moves;
    if (now === all[all.length - 1]) break;
    all.push(now);
  }
  return all;
};

describe("hints in a room", () => {
  it("go from use to use and win, from anywhere", () => {
    expect(press("")).toEqual(["", "L", "LL"]);
    expect(press("ss")).toEqual(["ss", "sssssL"]);
    for (const from of ["", "s", "ssss", "L", "sL", "sLs", "sssLs"])
      expect(checkRoom(line, press(from).at(-1) as string).ok).toBe(true);
  });

  it("go back to the last place with a way on", () => {
    expect(createHints(line).next("ssLss")).toEqual({
      kind: "back",
      moves: "ss",
    });
  });
});

describe("a play in a room", () => {
  it("knows the move that lost it", () => {
    const { lostFrom } = createHints(line);
    expect(lostFrom("ssL")).toBe("ssL");
    expect(lostFrom("ssLss")).toBe("ssL");
    expect(lostFrom("ss")).toBeNull();
    expect(lostFrom("LL")).toBeNull();
  });

  it("is reviewed only when it won", () => {
    expect(reviewMoves(line, { moves: "LL" })).toBe("LL");
    for (const bad of [
      null,
      "LL",
      { moves: "L" },
      { moves: "LLL" },
      { moves: 5 },
    ])
      expect(reviewMoves(line, bad)).toBe("");
  });
});
