import { describe, expect, it } from "vitest";
import e01 from "../../levels/combo/cr-e01.json";
import e02 from "../../levels/combo/cr-e02.json";
import e03 from "../../levels/combo/cr-e03.json";
import e04 from "../../levels/combo/cr-e04.json";
import e05 from "../../levels/combo/cr-e05.json";
import e06 from "../../levels/combo/cr-e06.json";
import e07 from "../../levels/combo/cr-e07.json";
import e08 from "../../levels/combo/cr-e08.json";
import h01 from "../../levels/combo/cr-h01.json";
import h02 from "../../levels/combo/cr-h02.json";
import h03 from "../../levels/combo/cr-h03.json";
import h04 from "../../levels/combo/cr-h04.json";
import h05 from "../../levels/combo/cr-h05.json";
import h06 from "../../levels/combo/cr-h06.json";
import h07 from "../../levels/combo/cr-h07.json";
import h08 from "../../levels/combo/cr-h08.json";
import m01 from "../../levels/combo/cr-m01.json";
import m02 from "../../levels/combo/cr-m02.json";
import m03 from "../../levels/combo/cr-m03.json";
import m04 from "../../levels/combo/cr-m04.json";
import m05 from "../../levels/combo/cr-m05.json";
import m06 from "../../levels/combo/cr-m06.json";
import m07 from "../../levels/combo/cr-m07.json";
import m08 from "../../levels/combo/cr-m08.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { guideOf } from "../../src/client/types/combo/guide-data.ts";
import {
  type Came,
  cameOf,
  cellOf,
  glidden,
  letterOn,
  under,
  valveLetter,
} from "../../src/client/types/combo/logic.ts";
import { itemsOf, topOf } from "../../src/client/types/combo/Shapes.tsx";
import { checkRoom, HINT_BUDGET, search } from "../../src/core/room.ts";
import {
  type ComboData,
  type ComboGame,
  gameOf,
  type Hall,
  hallOf,
  levelProblem,
  MECHANICS,
  mechanicsOf,
  type State,
} from "../../src/core/types/combo-sim.ts";

const LEVELS = [
  e01,
  e02,
  m01,
  m02,
  h01,
  e03,
  e04,
  m03,
  m04,
  h02,
  h03,
  e05,
  e06,
  m05,
  m06,
  h04,
  e07,
  e08,
  m07,
  m08,
  h05,
  h06,
  h07,
  h08,
];

const ON_WHEEL: ComboData = {
  ground: ["00132", "30...", "11...", "30..."],
  items: ["...F.", "S....", ".B...", "....."],
  wheels: [{ x: 3, y: 2, middle: 2, arms: "111-" }],
};
const ON_BLOCK: ComboData = {
  ground: ["1100", "1000", "1103"],
  items: ["SB..", "....", "...F"],
  rails: [{ x: 2, y: 0, z: 0, dir: "D", len: 2 }],
};

/** Each with whether one can get lost in it; the others are no levels. */
const ROOMS: readonly [name: string, canLose: boolean, data: ComboData][] = [
  ["cr-e01", false, e01.data],
  ["cr-e02", false, e02.data],
  ["cr-m01", true, m01.data as ComboData],
  ["cr-m02", true, m02.data],
  ["cr-h01", true, h01.data],
  ["cr-e03", false, e03.data],
  ["cr-e04", false, e04.data],
  ["cr-m03", true, m03.data],
  ["cr-m04", true, m04.data],
  ["cr-h02", true, h02.data],
  ["cr-h03", true, h03.data],
  ["cr-e08", false, e08.data as ComboData],
  ["cr-m07", true, m07.data],
  ["cr-m08", true, m08.data],
  ["cr-h06", true, h06.data],
  ["cr-h07", true, h07.data as ComboData],
  [
    "a rail that goes up and a fan",
    true,
    {
      ground: ["3320", "1302", "1000", "0000"],
      items: ["..W.", "..GF", "..S.", "...."],
      rails: [{ x: 1, y: 2, z: 0, dir: "^", len: 1 }],
    },
  ],
  [
    "soft ground in several places and a fan",
    true,
    {
      ground: ["23002", "30002", "33230", "22313", "13233"],
      items: ["....G", ".....", "W....", "..F.S", "....."],
      soft: [".#...", "....#", ".....", ".#.#.", "....#"],
    },
  ],
  [
    "a spring, a turntable, a fan and a rail",
    false,
    {
      ground: ["22...", "01...", "03...", "22200", "12113"],
      items: ["S....", ".....", ".W...", "G....", "...>F"],
      wheels: [{ x: 3, y: 1, middle: 2, arms: "3300" }],
      rails: [{ x: 3, y: 3, z: 2, dir: "L", len: 2 }],
    },
  ],
  ["a crate on a turntable", true, ON_WHEEL],
  ["a crate carried by a block", true, ON_BLOCK],
  [
    "a crate for a bubble, one that goes back, a plate and its lift",
    true,
    {
      ground: ["1311", "3110", "1221"],
      items: [".F..", ".PSO", ".pC."],
      up: 2,
    },
  ],
  [
    "metal of both kinds, a plate and its lift",
    true,
    {
      ground: ["1031", "1202", "1011"],
      items: [".PF.", ".Sp+", "...-"],
      up: 2,
    },
  ],
];

/** The same with water or with two walkers. */
const WATER_ROOMS: typeof ROOMS = [
  ["cr-e05", false, e05.data as ComboData],
  ["cr-e06", false, e06.data],
  ["cr-m05", true, m05.data],
  ["cr-m06", true, m06.data],
  ["cr-h04", true, h04.data as ComboData],
  ["cr-e07", false, e07.data],
  ["cr-h05", false, h05.data],
  ["cr-h08", false, h08.data],
  [
    "water and rails",
    false,
    {
      ground: ["3201", "3301", "1300", "1000"],
      items: ["....", ".0..", ".1.F", "S.G."],
      water: 1,
      rails: [
        { x: 1, y: 0, z: 2, dir: "R", len: 2 },
        { x: 1, y: 3, z: 0, dir: "^", len: 1 },
      ],
    },
  ],
  [
    "water and a crate",
    true,
    {
      ground: ["2323", "2110", "2220", "0220"],
      items: [".2..", ".SBG", ".F0.", "...."],
      water: 1,
    },
  ],
  [
    "water, metal, a rail and a spring",
    true,
    {
      ground: ["30020", "12303", "30201", "13000", "31311"],
      items: [".<.-.", "....0", "S..G.", ".....", ".F.2."],
      water: 2,
      rails: [{ x: 1, y: 2, z: 0, dir: "^", len: 1 }],
    },
  ],
  [
    "water, soft ground, a plate and a crate that lifts take along",
    true,
    {
      ground: ["1100", "1122"],
      items: ["SBpP", "0.1F"],
      soft: ["....", ".#.."],
      water: 0,
      up: 2,
    },
  ],
  [
    "two walkers and a spring",
    false,
    {
      ground: ["3113", "3112", "3102", "3001"],
      items: [".S..", "G.F.", "vS..", ".F.."],
    },
  ],
  [
    "two walkers and a crate that goes back",
    false,
    {
      ground: ["3331", "2130", "0020", "3000"],
      items: ["....", ".F..", "..FS", "G.CS"],
    },
  ],
  [
    "two walkers and a turntable",
    false,
    {
      ground: ["2323", "...0", "...0", "...0"],
      items: ["..GF", "...F", "...S", "...S"],
      wheels: [{ x: 1, y: 2, middle: 2, arms: "-022" }],
    },
  ],
  [
    "two walkers, a plate and its lift",
    false,
    {
      ground: ["3112", "1110", "0100", "0000"],
      items: ["G...", ".pP.", ".F.F", "SS.."],
      up: 2,
    },
  ],
  [
    "two walkers and blocks",
    true,
    {
      ground: ["3031", "2300", "2000", "0010"],
      items: ["..G.", ".FF.", "....", "..SS"],
      rails: [
        { x: 2, y: 2, z: 0, dir: "^", len: 2 },
        { x: 1, y: 2, z: 0, dir: "^", len: 1 },
      ],
    },
  ],
  [
    "two walkers, water and a crate",
    true,
    {
      ground: ["1111", "0011"],
      items: ["0S1S", "2BFF"],
      water: 1,
    },
  ],
];
const ALL = [...ROOMS, ...WATER_ROOMS];

/** Every position, with a play that leads there; none goes on from a won one. */
function reached(game: ComboGame): [State, string][] {
  const all = new Map([
    [game.key(game.start), [game.start, ""] as [State, string]],
  ]);
  for (const [state, moves] of all.values()) {
    if (game.isWon(state)) continue;
    for (const m of game.moves(state)) {
      const key = game.key(m.state);
      if (!all.has(key)) all.set(key, [m.state, moves + m.letter]);
    }
  }
  return [...all.values()];
}

/** Those from which a play goes on. */
const positions = (game: ComboGame) =>
  reached(game).filter(([state]) => !game.isWon(state));

/** Those from which nothing can be won any more: one pass back from the wins. */
function lostIn(game: ComboGame): [State, string][] {
  const all = reached(game);
  const before = new Map<string | number, (string | number)[]>();
  const canWin = new Set<string | number>();
  for (const [state] of all) {
    const from = game.key(state);
    if (game.isWon(state)) {
      canWin.add(from);
      continue;
    }
    for (const m of game.moves(state)) {
      const key = game.key(m.state);
      before.set(key, [...(before.get(key) ?? []), from]);
    }
  }
  // It also goes over those that are added on the way.
  for (const key of canWin)
    for (const from of before.get(key) ?? []) canWin.add(from);
  return all.filter(([state]) => !canWin.has(game.key(state)));
}

/** Presses Hint from `moves` until verify accepts the play. */
function follow(game: ComboGame, moves: string) {
  const hints = createHints(game);
  let now = moves;
  for (let n = 0; n < 60 && !checkRoom(game, now).ok; n++)
    now = hints.next(now).moves;
  return now;
}

describe("the combo levels", () => {
  /** How many mechanics a room has, by its difficulty. */
  const COUNTS: Record<string, number[]> = {
    easy: [2],
    medium: [2, 3],
    hard: [3, 4, 5],
  };

  it.each(LEVELS)("$id: is as large as its difficulty allows", (level) => {
    const data = level.data as ComboData;
    const game = gameOf(hallOf(data));
    expect(COUNTS[level.difficulty]).toContain(mechanicsOf(data).length);
    // More would make the hints slow on a phone.
    expect(reached(game).length).toBeLessThanOrEqual(2_300);
    if (level.difficulty === "easy") expect(lostIn(game)).toEqual([]);
  });

  it("are a set with some of everything", () => {
    const sets = LEVELS.map(({ data }) => mechanicsOf(data as ComboData));
    const names = sets.map((set) => set.join("+"));
    expect(new Set(names).size).toBe(names.length);
    for (const mechanic of MECHANICS)
      expect(
        sets.filter((set) => set.includes(mechanic)).length,
        mechanic,
      ).toBeGreaterThanOrEqual(4);
    for (const difficulty of Object.keys(COUNTS))
      expect(
        LEVELS.filter((level) => level.difficulty === difficulty).length,
        difficulty,
      ).toBeGreaterThanOrEqual(8);
  });
});

describe("combo hints", () => {
  it.each(ALL)(
    "%s: win from the start and from lost positions",
    (_name, canLose, data) => {
      expect(levelProblem(data)).toBeUndefined();
      const game = gameOf(hallOf(data));
      const lost = lostIn(game);
      expect(lost.length > 0).toBe(canLose);
      const some = lost.filter((_, n) => n % Math.ceil(lost.length / 8) === 0);
      for (const moves of ["", ...some.map(([, moves]) => moves)])
        expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
    },
  );
});

describe("a tap", () => {
  /** What the taps on `ids` do after `moves`. */
  const taps = (data: ComboData, moves: string, ids: string[]) => {
    const hall = hallOf(data);
    const state = stateOf(gameOf(hall), moves);
    return ids.map((id) => letterOn(hall, state, id));
  };

  it("uses a part made for it, and what the walker stands on", () => {
    // On an arm: the middle is beside it, its button still turns.
    const ids = ["arm 0 2", "hub 0", "button 0", "cell 0"];
    expect(taps(e01.data, "1U", ids)).toEqual(["1", "R", "1", undefined]);
  });

  it("steps onto what is beside the walker, but uses what is too high", () => {
    const rail: ComboData = {
      ground: ["000"],
      items: ["S.F"],
      rails: [{ x: 1, y: 0, z: 0, dir: "^", len: 2 }],
    };
    const ids = ["block 0", "send 0 0"];
    expect(taps(rail, "", ids)).toEqual(["R", "1"]);
    expect(taps(rail, "R", ids)).toEqual(["1", "1"]);
    expect(taps(rail, "1", ids)).toEqual(["1", "1"]);
  });

  it("glides over a cell that is not beside the walker", () => {
    const fan: ComboData = { ground: ["20000"], items: ["S..FW"] };
    const ids = ["cell 1", "cell 2", "cell 3"];
    expect(taps(fan, "", ids)).toEqual(["R", "R", undefined]);
  });
});

describe("a tap with two walkers", () => {
  const both: ComboData = {
    ground: ["1111", "0011"],
    items: ["0S1S", "2.FF"],
    water: 1,
  };

  it("turns the valve of the walker that is tapped", () => {
    const hall = hallOf(both);
    const game = gameOf(hall);
    // One on the 0 and one on the 1, where the water stands already.
    const state = stateOf(game, "L");
    const tapped = ["walker 0", "walker 1"].map((id) =>
      letterOn(hall, state, id),
    );
    expect(tapped).toEqual(["1", "2"]);
    expect(valveLetter(hall, state)).toBe("1");
    const low = stateOf(game, "L1");
    expect(low.water).toBe(0);
    expect(valveLetter(hall, low)).toBe("2");
    expect(stateOf(game, "L12").water).toBe(1);
  });

  it("goes the way that brings one there, and in doubt the way before", () => {
    const hall = hallOf({ ground: ["0000", "0000"], items: ["S...", ".SFF"] });
    const { start } = gameOf(hall);
    expect(letterOn(hall, start, "cell 6")).toBe("R");
    expect(letterOn(hall, start, "cell 7")).toBeUndefined();
    // Right of the one, over the other: both could go there.
    expect(letterOn(hall, start, "cell 1")).toBeUndefined();
    expect(letterOn(hall, start, "cell 1", "L")).toBeUndefined();
    expect(letterOn(hall, start, "cell 1", "U")).toBe("U");
  });
});

describe("a tap on a crate that stands on a block", () => {
  // Pushed onto it; then the walker goes back, away from both.
  const tapOn = (kind: string) => {
    const items = [`S${kind}..`, "....", "...F"];
    const hall = hallOf({ ...ON_BLOCK, items });
    const state = stateOf(gameOf(hall), "RL");
    expect(state.boxes).toMatchObject([
      { cell: 2, z: 1 },
      { cell: 2, z: 0 },
    ]);
    return ["crate 0", "block 0"].map((id) => letterOn(hall, state, id));
  };

  it("uses the crate if it has a use, else the block", () => {
    expect(tapOn("B")).toEqual(["1", "1"]);
    expect(tapOn("O")).toEqual(["1", "2"]);
    expect(tapOn("C")).toEqual(["1", "2"]);
  });
});

describe("the combo board", () => {
  const look = { dir: "D" } as const;

  it.each([
    ["turntable", ON_WHEEL, "wheel"],
    ["block", ON_BLOCK, "rails"],
  ] as const)("needs a crate that a %s carries", (_name, data, mechanic) => {
    const hall = hallOf(data);
    const game = gameOf(hall);
    const way = search(game, game.start, HINT_BUDGET);
    const moves = way.kind === "found" ? way.moves : "";
    expect(checkRoom(game, moves)).toEqual({ ok: true });
    const isCarried = [...moves].some((letter, n) => {
      const came = cameOf(hall, stateOf(game, moves.slice(0, n)), letter);
      const [from, to] = [came?.before, came?.move.state].map((s) => s?.boxes);
      return (
        came?.move.uses.includes(mechanic) && from?.[0]?.cell !== to?.[0]?.cell
      );
    });
    expect(isCarried).toBe(true);
  });

  /** What the taps on all that is drawn do, as RoomBoard asks for them. */
  const tapsIn = (hall: Hall, state: State, last = "") =>
    itemsOf(hall, state, look).flatMap(({ id, ghost }) => {
      if (ghost) return [];
      const letter = letterOn(hall, state, id, last);
      const to = cellOf(hall, state, id);
      // With two walkers there is no other step than that of `letterOn`.
      if (letter || to < 0 || state.at === undefined) return letter ?? [];
      return adjacentDir(hall.w, hall.h, state.at, to) ?? [];
    });
  const isTwo = ([, , { items }]: (typeof ALL)[number]) =>
    items.join("").split("S").length > 2;

  it.each(ALL.filter((room) => !isTwo(room)))(
    "%s: is won by taps alone",
    (_name, _canLose, data) => {
      const hall = hallOf(data);
      const game = gameOf(hall);
      for (const [state] of positions(game)) {
        const taps = tapsIn(hall, state);
        for (const { letter } of game.moves(state))
          expect(taps).toContain(letter);
      }
    },
  );

  // A step can lie beside both walkers in different ways, so not every one has a
  // tap at any time: but the taps there are lead to the flags.
  it.each(ALL.filter(isTwo))(
    "%s: is won by taps alone with two",
    (_name, _canLose, data) => {
      const hall = hallOf(data);
      const game = gameOf(hall);
      const seen = new Map([["", [game.start, ""] as [State, string]]]);
      let isWon = false;
      for (const [state, last] of seen.values()) {
        isWon ||= game.isWon(state);
        if (game.isWon(state)) continue;
        const taps = tapsIn(hall, state, last);
        for (const { letter, state: next } of game.moves(state)) {
          const isUse = !["U", "D", "L", "R"].includes(letter);
          if (isUse) expect(taps).toContain(letter);
          if (taps.includes(letter))
            seen.set(`${game.key(next)} ${letter}`, [next, letter]);
        }
      }
      expect(isWon).toBe(true);
    },
  );

  it.each(ALL)(
    "%s: has the same items all the time, and none jumps",
    (_name, _canLose, data) => {
      const hall = hallOf(data);
      const game = gameOf(hall);
      // Those that move are the same as well, or the clock starts anew.
      const idsOf = (items: ReturnType<typeof itemsOf>) =>
        items
          .map(({ id, room, grows }) =>
            room === undefined && !grows ? id : `${id} moves`,
          )
          .sort();
      const all = idsOf(itemsOf(hall, game.start, look));
      expect(new Set(all).size).toBe(all.length);
      for (const [state] of positions(game)) {
        const before = itemsOf(hall, state, look);
        for (const { letter, state: next } of game.moves(state)) {
          const came = cameOf(hall, state, letter);
          const after = itemsOf(hall, next, { ...look, came });
          expect(idsOf(after)).toEqual(all);
          for (const id of [under(hall, next)].flat())
            expect(after.map((item) => item.id)).toContain(id);
          for (const i of next.walkers.keys()) {
            const n = i - next.walkers.length;
            const [from, to] = [before.at(n), after.at(n)];
            if (!from || !to) continue;
            expect(to.box.z1).toBeLessThanOrEqual(topOf(hall));
            // The clock takes a walker along a way only from exactly there.
            if (!came?.move.trace.walkers[i]) continue;
            const { x, y, z } = to.via?.[0] ?? { x: 9, y: 9, z: 9 };
            expect(to.box.x0 + x).toBeCloseTo(from.box.x0);
            expect(to.box.y0 + y).toBeCloseTo(from.box.y0);
            expect(to.box.z0 + z).toBeCloseTo(from.box.z0);
          }
        }
        const bump = { letter: "1", n: 1 };
        const other = { ...look, bump, isAirHidden: true };
        expect(idsOf(itemsOf(hall, state, other))).toEqual(all);
      }
    },
  );
});

describe("a glide onto a spring", () => {
  it("counts its cells without the throw", () => {
    const hall = hallOf({ ground: ["300000"], items: ["S..>FW"] });
    const came = cameOf(hall, gameOf(hall).start, "R") as Came;
    expect(came.move.state.at).toBe(4);
    expect(came.move.uses).toEqual(["wind", "spring"]);
    expect(glidden(hall, came)).toBe(3);
  });
});

describe("the combo guide", () => {
  const guides = [undefined, ...ALL.map(([, , data]) => data)].map(guideOf);

  it("wins each demo, after one move that is refused", () => {
    for (const { hall, frames } of guides.flatMap((g) => g.lessons)) {
      const game = gameOf(hall);
      const end = frames.at(-1);
      expect(end?.solved).toBe(true);
      expect(checkRoom(game, end?.moves ?? "")).toEqual({ ok: true });
      const refused = frames.filter((f) => f.bump);
      expect(refused).toHaveLength(1);
      for (const f of refused)
        expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.bump);
    }
  });

  it("has a tab for each mechanic of the level", () => {
    for (const [, , data] of ALL)
      expect(guideOf(data).lessons).toHaveLength(mechanicsOf(data).length);
  });
});
