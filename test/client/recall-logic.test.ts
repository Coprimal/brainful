import { describe, expect, it } from "vitest";
import easy from "../../levels/recall/rc-e01.json";
import hard from "../../levels/recall/rc-h01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FRAMES,
  HAND,
  KEYS,
  RULES,
} from "../../src/client/types/recall/guide-data.ts";
import {
  isSolved,
  litOf,
  nextOf,
  orderOf,
  otherWay,
  type Play,
  resumed,
  START,
  tapped,
  ticked,
  turnedTo,
  WAYS,
  waitOf,
} from "../../src/client/types/recall/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/recall.ts";
import type { RecallData } from "../../src/core/types/recall-sim.ts";
import {
  levelProblem,
  roundMs,
  tapsOf,
} from "../../src/core/types/recall-sim.ts";

const LEVELS = [easy, hard] as unknown as Level[];
const dataOf = (level: Level) => level.data as RecallData;

/** Runs the board until it waits for the player; what lit up on the way. */
function watch(d: RecallData, from: Play): { play: Play; seen: number[] } {
  const seen: number[] = [];
  let play = from;
  while (waitOf(play) !== null) {
    play = ticked(d, play);
    const lit = litOf(d, play);
    if (lit !== null) seen.push(lit);
  }
  return { play, seen };
}

/** Plays on by the hints, from any state. */
function hintOn(d: RecallData, from: Play): Play {
  let play = from;
  while (!isSolved(d, play)) {
    play = watch(d, play).play;
    const next = nextOf(d, play);
    if (next === null) throw new Error("no hint in the player's turn");
    play = tapped(d, play, next);
  }
  return play;
}

describe("recall board", () => {
  it("is solved by repeating what lit up, whichever way it is turned", () => {
    for (const level of LEVELS) {
      const d = dataOf(level);
      for (let way = 0; way < WAYS; way++) {
        const place = turnedTo(d.size, way);
        expect(new Set(place).size).toBe(d.size ** 2);
        const taps: number[] = [];
        let play = START;
        while (!isSolved(d, play)) {
          const shown = watch(d, play);
          play = shown.play;
          // The player sees and taps places on the board.
          for (const at of shown.seen.map((s) => place[s])) {
            const square = place.indexOf(at ?? -1);
            play = tapped(d, play, square);
            taps.push(square);
          }
        }
        expect(verify(level, { taps })).toEqual({ ok: true });
      }
    }
  });

  it("turns the board in eight ways that all differ", () => {
    const ways = Array.from({ length: WAYS }, (_, w) => turnedTo(3, w));
    expect(new Set(ways.map(String)).size).toBe(WAYS);
    expect(ways[0]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const r of [0, 0.5, 0.999]) expect(otherWay(3, () => r)).not.toBe(3);
  });

  it("shows the round again after a wrong tap and keeps the rounds before", () => {
    const d = dataOf(LEVELS[0]);
    let play = watch(d, START).play;
    play = watch(d, tapped(d, play, d.rounds[0][0])).play;
    play = tapped(d, play, d.rounds[1][0]);
    const other = [8, 7, 6].find((s) => !d.rounds[1].includes(s)) ?? -1;
    const wrong = tapped(d, play, other);
    expect(wrong).toMatchObject({ round: 1, taps: [], wrong: other });
    const again = watch(d, wrong);
    expect(again.seen).toEqual(d.rounds[1]);
    expect(again.play).toMatchObject({ round: 1, phase: "turn", wrong: null });
  });

  it("starts a show that was cut short over, and leaves a turn alone", () => {
    const d = dataOf(LEVELS[1]);
    const round = 3;
    const cut: Play = { ...START, round, step: 4 };
    expect(watch(d, resumed(cut)).seen).toEqual(d.rounds[round]);
    const turn: Play = { ...START, round, phase: "turn", taps: [22, 5] };
    expect(resumed(turn)).toBe(turn);
  });

  it("does nothing with a tap during a show", () => {
    const d = dataOf(LEVELS[0]);
    expect(tapped(d, START, d.rounds[0][0])).toBe(START);
    expect(nextOf(d, START)).toBeNull();
  });

  it("is solved by hints from any state of the player's turn", () => {
    for (const level of LEVELS) {
      const d = dataOf(level);
      for (let round = 0; round < d.rounds.length; round++) {
        const taps = d.rounds[round].slice(0, Math.floor(round / 2));
        const end = hintOn(d, { ...START, round, phase: "turn", taps });
        expect(end.taps).toEqual(d.rounds.at(-1));
      }
    }
  });

  it("keeps the pace that the time limit counts with", () => {
    const d = dataOf(LEVELS[1]);
    for (let round = 0; round < d.rounds.length; round++) {
      let play: Play = { ...START, round };
      let ms = 0;
      while (play.phase === "show") {
        ms += waitOf(play) ?? 0;
        play = ticked(d, play);
      }
      ms += waitOf({ ...play, phase: "right" }) ?? 0;
      const n = orderOf(d, play).length;
      expect(roundMs(n) - ms).toBe(n * 600);
    }
    expect(tapsOf(d)).toHaveLength(28);
  });
});

describe("recall guide", () => {
  it("plays a level of three rounds, one tap wrong, to its end", () => {
    expect(levelProblem(DEMO)).toBeNull();
    const downs = FRAMES.filter((f) => f.down);
    expect(downs.map((f) => f.at)).toEqual(HAND);
    expect(downs.filter((f) => f.play.phase === "wrong")).toHaveLength(1);
    const last = FRAMES.at(-1)?.play ?? START;
    expect(isSolved(DEMO, last)).toBe(true);
    // Nothing is tapped while a round is shown
    for (const { play, at } of FRAMES)
      expect(at === null).toBe(play.phase === "show");
  });

  it("keeps its texts short", () => {
    for (const { text } of [...RULES, ...KEYS])
      expect(checkText(text)).toEqual([]);
  });
});
