import { describe, expect, it } from "vitest";
import e01 from "../../levels/echo/ec-e01.json";
import h01 from "../../levels/echo/ec-h01.json";
import m01 from "../../levels/echo/ec-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  CAST,
  DEMO,
  LIMITS,
  MORE,
  type Picture,
  pictureOf,
  rulesOf,
  SHOTS,
  TEXT,
} from "../../src/client/types/echo/guide-data.ts";
import {
  createHints,
  letterOfTap,
  playOf,
  selfOf,
  stripsOf,
} from "../../src/client/types/echo/logic.ts";
import { verify } from "../../src/core/types/echo.ts";
import {
  cellAt,
  cellsAt,
  isOpen,
  isWon as isWonPlay,
  type Place,
  parsePlace,
  replay,
  step,
} from "../../src/core/types/echo-sim.ts";
import { solve } from "../../src/core/types/echo-solve.ts";

const LEVELS = [
  ["ec-e01", e01],
  ["ec-m01", m01],
  ["ec-h01", h01],
] as const;
type Json = (typeof LEVELS)[number][1];

const placeOf = (level: Json) => parsePlace(level.data) as Place;
const isWon = (level: Json, moves: string) =>
  verify(level as Parameters<typeof verify>[0], { moves }).ok;

/** Presses Hint from `moves` until verify accepts the play. */
function follow(level: Json, moves: string) {
  const hints = createHints(placeOf(level));
  const kinds: string[] = [];
  let now = moves;
  while (!isWon(level, now) && kinds.length < 40) {
    const hint = hints.next(now);
    kinds.push(hint.kind);
    now = hint.moves;
  }
  return { now, kinds };
}

/** The first self never leaves the start. */
const WRONG_SELF = "WWWWBWW";

describe("the echo board", () => {
  it.each(LEVELS)("%s: hints win from anywhere", (_id, level) => {
    const place = placeOf(level);
    const way = solve(place) as string;
    // The last self waits until nobody holds a door for it any more, or walks
    // past its hundred ticks.
    const late = `${way.slice(0, way.lastIndexOf("B") + 1)}${"W".repeat(97)}`;
    for (const moves of ["", way.slice(0, 5), WRONG_SELF, late]) {
      expect(replay(place, moves).isLegal).toBe(true);
      expect(isWon(level, follow(level, moves).now)).toBe(true);
    }
    expect(solve(place, playOf(place, late))).toBeNull();
    expect(follow(level, late).kinds[0]).toBe("back");
  });

  it("goes back into the walk of the self that went wrong", () => {
    const place = placeOf(e01);
    expect(solve(place, playOf(place, WRONG_SELF))).toBeNull();
    // It could still have walked on, so only going back came too early.
    expect(createHints(place).next(WRONG_SELF)).toEqual({
      kind: "more",
      moves: "WWWW",
    });
    // Ninety-nine waits leave it one step: too few for the way to the plate.
    const slow = `${"W".repeat(99)}BL`;
    const hint = createHints(place).next(slow);
    expect(hint.kind).toBe("way");
    expect(selfOf(hint.moves)).toBe(1);
  });

  it("takes back a return to the start of time", () => {
    const place = placeOf(h01);
    const way = solve(place) as string;
    const first = way.slice(0, way.indexOf("B"));
    const { past, walk } = playOf(place, `${first}B`);
    expect(walk).toEqual([place.start]);
    expect(playOf(place, `${first}B`.slice(0, -1))).toEqual({
      past: [],
      walk: past[0],
    });
  });

  it.each(LEVELS)("%s: every legal step has a tap", (_id, level) => {
    const place = placeOf(level);
    const way = solve(place) as string;
    for (let n = 0; n <= way.length; n++) {
      const play = playOf(place, way.slice(0, n));
      const taps = place.cells.map((_, cell) => letterOfTap(place, play, cell));
      for (const dir of ["U", "D", "L", "R"])
        if ("play" in step(place, play, dir)) expect(taps).toContain(dir);
    }
  });

  it("shows on the strips who is on which plate, and when", () => {
    const place = parsePlace({
      rows: ["Sab.AB", ".....F"],
      selves: 3,
    }) as Place;
    expect(stripsOf(place, playOf(place, "RWRRLBRRB"))).toEqual([
      {
        end: 5,
        stands: [
          { plate: "a", from: 1, to: 2 },
          { plate: "b", from: 3, to: 3 },
          { plate: "b", from: 5, to: null },
        ],
      },
      {
        end: 2,
        stands: [
          { plate: "a", from: 1, to: 1 },
          { plate: "b", from: 2, to: null },
        ],
      },
      { end: 0, stands: [] },
    ]);
    // The current self has not stood there for ever yet.
    expect(stripsOf(place, playOf(place, "RW"))[0]?.stands).toEqual([
      { plate: "a", from: 1, to: 2 },
    ]);
  });
});

describe("echo guide data", () => {
  const RULES = rulesOf(undefined);

  it("is a legal play that wins, after one tap that does nothing", () => {
    const { play, isLegal } = replay(BOARD, SHOTS.at(-1)?.moves ?? "");
    expect([parsePlace(DEMO), isLegal]).toEqual([BOARD, true]);
    expect(isWonPlay(BOARD, play)).toBe(true);
    expect(SHOTS.filter((f) => f.solved)).toEqual([SHOTS.at(-1)]);
    const stuck = SHOTS.filter((f) => f.stuck);
    expect(stuck).toHaveLength(1);
    for (const f of stuck)
      expect(step(BOARD, f.play, f.stuck ?? "")).toEqual({ reason: "door" });
    // The hand is on the cell or the button of what comes of its press.
    const presses = SHOTS.flatMap((f, n) =>
      f.isDown ? [[f, SHOTS[n + 1]] as const] : [],
    );
    expect(presses).toHaveLength(6);
    for (const [{ tap, play }, next] of presses) {
      const letter = next?.stuck ?? next?.moves.at(-1);
      expect(next?.tap).toBe(tap);
      expect(
        typeof tap === "number" ? letterOfTap(BOARD, play, tap) : tap,
      ).toBe(letter);
    }
  });

  it("draws positions of the core that show what the rule says", () => {
    const pictures = [
      ...RULES.flatMap((r) => r.pictures),
      ...LIMITS.map((l) => l.picture),
    ];
    for (const picture of pictures) {
      const { place, play } = pictureOf(picture);
      expect(replay(place, picture.moves).isLegal).toBe(true);
      expect(picture.from + picture.cols).toBeLessThanOrEqual(place.w);
      if (picture.refused)
        expect(step(place, play, picture.refused)).toEqual({ reason: "door" });
    }
    const show = (picture: Picture) => {
      const { place, play } = pictureOf(picture);
      const at = cellsAt(play);
      const door = isOpen(place, at, picture.row.indexOf("A"));
      return `${at.map((i) => picture.row[i]).join("")} ${door ? "open" : "shut"}`;
    };
    // Who stands where, the first self first.
    expect(RULES.map((r) => r.pictures.map(show))).toEqual([
      ["S shut"],
      ["a open"],
      ["a open", "SS shut"],
      ["SS shut", "aS open"],
      [".S shut"],
      [".S shut"],
    ]);
    expect(LIMITS.map((l) => show(l.picture))).toEqual([
      ".. shut",
      "A open",
      "Sa open",
    ]);
    const { play } = pictureOf(LIMITS[0]?.picture as Picture);
    expect(cellAt(play.past[0] ?? [], 1)).toBe(cellAt(play.walk, 1));
  });

  it("tells of waiting only where a self has more than one plate", () => {
    expect(rulesOf(m01.data)).toEqual(RULES);
    expect(rulesOf(e01.data)).toEqual(RULES.filter((r) => !r.of));
    expect(RULES.filter((r) => r.of)).toHaveLength(1);
  });

  it("says each thing in one short sentence", () => {
    for (const text of [
      TEXT,
      MORE,
      CAST.you.text,
      CAST.copy.text,
      ...[...RULES, ...LIMITS].map((r) => r.text),
    ])
      expect(checkText(text)).toEqual([]);
  });
});
