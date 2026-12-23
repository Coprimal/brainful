import { describe, expect, it } from "vitest";
import h01 from "../../levels/knight/j-h01.json";
import m01 from "../../levels/knight/j-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  RULES,
  TEXT,
} from "../../src/client/types/knight/guide-data.ts";
import {
  boardOf,
  innerHoles,
  isSolved,
  isStuck,
  jump,
  nextHint,
  pairsOf,
  reviewWalk,
  squareAt,
  turn,
  type Walk,
  waysOn,
} from "../../src/client/types/knight/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/knight.ts";

const MEDIUM = boardOf(m01.data);
const HARD = boardOf(h01.data);

describe("knight board", () => {
  it("jumps to a marked square only", () => {
    const walk: Walk = [0];
    expect(waysOn(HARD, walk)).toEqual([7, 11]);
    expect(jump(HARD, walk, 7)).toEqual([0, 7]);
    expect(jump(HARD, walk, 1)).toBe(walk);
    expect(jump(HARD, [0, 7], 0)).toEqual([0, 7]);
    expect(jump(HARD, walk, -1)).toBe(walk);
  });

  it("finds no square in a hole or beside the board", () => {
    expect(squareAt(MEDIUM, 0, 1)).toBe(MEDIUM.start);
    expect(squareAt(MEDIUM, 0, 0)).toBe(-1);
    expect(squareAt(MEDIUM, -1, 1)).toBe(-1);
    expect(squareAt(MEDIUM, 4, 0)).toBe(-1);
  });

  it("fills a hole inside the board, not one open to the edge", () => {
    expect(innerHoles(boardOf({ rows: ["S..", ".#.", "..."] }))).toEqual([4]);
    const rows = ["S....", ".##..", ".....", "..#..", "..#.."];
    expect(innerHoles(boardOf({ rows }))).toEqual([6, 7]);
    expect(innerHoles(MEDIUM)).toEqual([]);
  });

  it("goes through the marked squares both ways round", () => {
    const ways = [3, 8, 5];
    expect(turn(ways, -1, "ArrowRight")).toBe(3);
    expect(turn(ways, -1, "ArrowLeft")).toBe(5);
    expect(turn(ways, 3, "ArrowRight")).toBe(8);
    expect(turn(ways, 5, "ArrowDown")).toBe(3);
    expect(turn(ways, 3, "ArrowUp")).toBe(5);
    expect(turn([], -1, "ArrowRight")).toBe(-1);
  });

  it("hints lead to a full tour, from the start and from a dead end", () => {
    for (const [b, data] of [
      [MEDIUM, m01.data],
      [HARD, h01.data],
    ] as const) {
      // Always the first way on: a wrong one on both boards
      let lost: Walk = [b.start];
      while (!isStuck(b, lost))
        lost = jump(b, lost, waysOn(b, lost)[0] as number);
      expect(nextHint(b, lost).kind).toBe("back");
      for (const from of [[b.start], lost]) {
        let walk: Walk = from;
        let backs = 0;
        for (let n = 0; n < 40 && !isSolved(b, walk); n++) {
          const hint = nextHint(b, walk);
          if (hint.kind === "back") backs++;
          walk = hint.walk;
        }
        expect(backs).toBe(from === lost ? 1 : 0);
        const level = { data } as unknown as Level;
        expect(verify(level, { walk: pairsOf(b, walk) }).ok).toBe(true);
      }
    }
  });

  it("reviews an accepted walk only", () => {
    const right = solution(m01.data);
    expect(pairsOf(MEDIUM, reviewWalk(MEDIUM, right))).toEqual(right?.walk);
    const start = [MEDIUM.start];
    expect(reviewWalk(MEDIUM, null)).toEqual(start);
    expect(reviewWalk(MEDIUM, { walk: [null, 3] })).toEqual(start);
    expect(reviewWalk(MEDIUM, { walk: right?.walk.slice(0, 5) })).toEqual(
      start,
    );
  });
});

describe("knight guide", () => {
  it("plays the demo by the game's rules to the end", () => {
    const b = boardOf(DEMO.d);
    const played = DEMO.walk
      .slice(1)
      .reduce<Walk>((walk, i) => jump(b, walk, i), [b.start]);
    expect(played).toEqual(DEMO.walk);
    expect(isSolved(b, played)).toBe(true);
  });

  it("shows legal strips, stuck on the last one only, where a tour exists", () => {
    const boards = RULES.map(({ strip }) => ({
      ...strip,
      b: boardOf(strip.d),
    }));
    for (const { b, walk } of boards)
      expect(
        walk.slice(1).reduce<Walk>((w, i) => jump(b, w, i), [b.start]),
      ).toEqual(walk);
    expect(boards.map(({ b, walk }) => isStuck(b, walk))).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(solution(boards[3]?.d)).not.toBeNull();
  });

  it("keeps every text short", () => {
    for (const text of [
      TEXT,
      ...RULES.map((r) => r.text),
      ...KEYS.map((k) => k.text),
    ])
      expect(checkText(text)).toEqual([]);
  });
});
