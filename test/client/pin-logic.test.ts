import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  filmOf,
  playTo,
  RIGHT,
  rulesOf,
  TEXT,
  WRONG,
} from "../../src/client/types/pin/guide-data.ts";
import {
  advance,
  ask,
  type Board,
  type Heap,
  isAwake,
  isHintFree,
  isOver,
  newBoard,
  pullPin,
  undo,
} from "../../src/client/types/pin/logic.ts";
import { spotOf } from "../../src/client/types/pin/places.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/pin.ts";
import type { PinData } from "../../src/core/types/pin-sim.ts";
import { study } from "../../src/core/types/pin-solve.ts";

const MEDIUM: PinData = {
  things: ["a.g", ".f.", ".fw"],
  pins: ["r.l", ".R.", ".dl"],
  basket: 1,
};

/** Until all lies still. */
function rest(b: Board): void {
  while (isAwake(b)) advance(b);
}

/** What lies there in the picture, as the rules write it. */
const lettersOf = ({ solids, water }: Heap) =>
  [...solids.map((s) => s.kind), ..."w".repeat(water)].sort().join("");

/** Every order of pulls until the game is over. */
function ordersOf(data: PinData, pulls: number[] = []): number[][] {
  const b = newBoard(data);
  for (const pin of pulls) pullPin(b, pin);
  if (b.state.out !== "play") return [pulls];
  const left = b.state.pins.flatMap((isIn, pin) => (isIn ? [pin] : []));
  if (left.length === 0) return [pulls];
  return left.flatMap((pin) => ordersOf(data, [...pulls, pin]));
}

describe("pin: the board", () => {
  it("shows what the rules say after every order of hurried pulls", () => {
    const orders = ordersOf(MEDIUM);
    expect(orders.length).toBeGreaterThan(100);
    // Water that fell into the basket does not put out a later fire.
    expect(orders).toContainEqual([1, 2, 3, 5, 4]);
    for (const [i, pulls] of orders.entries()) {
      const b = newBoard(MEDIUM);
      for (const pin of pulls) {
        pullPin(b, pin);
        // Some all at once, the others in the middle of a fall.
        for (let n = 0; n < (i % 4) * 15; n++) advance(b);
      }
      rest(b);
      const name = pulls.join();
      expect(b.rooms.map(lettersOf), name).toEqual(b.state.rooms);
      const burning = b.ground[1].solids.some((s) => s.kind === "f");
      expect(burning, name).toBe(b.state.out === "basket");
      const acorn = b.solids.find((s) => s.kind === "a");
      expect(acorn?.isBurnt, name).toBe(b.state.out === "burnt");
      for (const { room, col, solids } of [...b.rooms, ...b.ground])
        for (const [n, s] of solids.entries())
          expect([s.x, s.y], name).toEqual(
            spotOf(b.places, room, col, n, s.kind),
          );
    }
  });

  it("does not charge twice for a hint after an undo", () => {
    const b = newBoard(MEDIUM);
    const all = study(MEDIUM);
    expect(isHintFree(b, all)).toBe(false);
    expect(ask(b, all)).toBe("pull");
    pullPin(b, 1);
    expect(isHintFree(b, all)).toBe(false);
    undo(b);
    expect(isHintFree(b, all)).toBe(true);
    // The shell counts again from here on.
    expect(isHintFree(newBoard(MEDIUM), all)).toBe(false);
  });

  it("wins after a loss and an undo, with pulls that verify accepts", () => {
    const b = newBoard(MEDIUM);
    pullPin(b, 1);
    pullPin(b, 0);
    expect(b.state.out).toBe("burnt");
    expect(isOver(b)).toBe(false);
    rest(b);
    expect(isOver(b)).toBe(true);
    expect(pullPin(b, 3)).toBeNull();

    expect(undo(b)).toBe(true);
    expect(isAwake(b)).toBe(false);
    for (const pin of [3, 0, 5]) pullPin(b, pin);
    // Won in the rules, so there is no way back while it still falls.
    expect(undo(b)).toBe(false);
    rest(b);
    expect(b.isEnded).toBe(true);
    expect(
      verify({ data: MEDIUM } as unknown as Level, { pulls: b.pulls }),
    ).toEqual({ ok: true });
  });
});

describe("pin: guide", () => {
  it("burns the acorn first, plays again, and then wins", () => {
    const level = { data: DEMO } as unknown as Level;
    expect(verify(level, { pulls: WRONG })).toEqual({
      ok: false,
      reason: "burnt",
    });
    expect(verify(level, { pulls: RIGHT })).toEqual({ ok: true });

    const film = filmOf();
    const again = film.presses[WRONG.length];
    playTo(film, again.tick);
    expect(isOver(film.board)).toBe(true);
    expect(film.board.state.out).toBe("burnt");
    playTo(film, film.end);
    expect(film.board.isEnded).toBe(true);
    expect(film.board.pulls).toEqual(RIGHT);
  });

  it("has short texts, and rules only for what the level has", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const { text } of [...rulesOf(), ...rulesOf(DEMO)])
      expect(checkText(text)).toEqual([]);
    expect(rulesOf(MEDIUM)).toEqual(rulesOf());
    // One pin a room, and its gem can't get to the basket before the acorn.
    const [all, demo] = [rulesOf(), rulesOf(DEMO)];
    expect(demo.map((r) => r.of)).toEqual(["pull", "water", "fire", "gems"]);
    expect(demo[3].text).not.toEqual(all[3].text);
  });
});
