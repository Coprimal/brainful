import { describe, expect, it } from "vitest";
import { random } from "../../src/core/economy/daily.ts";
import type { Level } from "../../src/core/level.ts";
import {
  type Boxed,
  DIRS,
  type RoomGame,
  replayRoom,
  topOf,
} from "../../src/core/room.ts";
import * as bubble from "../../src/core/types/bubble-sim.ts";
import * as climb from "../../src/core/types/climb-sim.ts";
import {
  type ComboData,
  direct,
  idle,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/combo.ts";
import {
  type ComboMove,
  gameOf,
  hallOf,
  heightOf,
  levelProblem,
  MECHANICS,
  type Mechanic,
  mechanicsOf,
  type State,
} from "../../src/core/types/combo-sim.ts";
import * as lift from "../../src/core/types/lift-sim.ts";
import * as magnet from "../../src/core/types/magnet-sim.ts";
import * as rails from "../../src/core/types/rails-sim.ts";
import * as rewind from "../../src/core/types/rewind-sim.ts";
import * as sink from "../../src/core/types/sink-sim.ts";
import * as twins from "../../src/core/types/twins-sim.ts";
import * as water from "../../src/core/types/water-sim.ts";
import * as wheel from "../../src/core/types/wheel-sim.ts";
import * as wind from "../../src/core/types/wind-sim.ts";

// Rooms written here only, never a real level's.

/** One easy level for each mechanic, with the shortest way. */
const LEVELS: readonly [ComboData, string][] = [
  [{ ground: ["331", "000"], items: ["F.P", "SBp"], up: 1 }, "RRULL"],
  [
    {
      ground: ["303", "000"],
      items: ["02S", "..F"],
      water: 2,
      rails: [{ x: 1, y: 1, z: 1, dir: "L", len: 1 }],
    },
    "LL12DRR",
  ],
  [
    {
      ground: ["010", "110", "130", "300"],
      items: ["...", "+..", ".FC", "..S"],
    },
    "UUU1lLD",
  ],
  [{ ground: ["312", "102"], items: ["F.O", ".WS"] }, "U1L"],
  [{ ground: ["023", "001"], items: ["S>F", "SF."] }, "DRU"],
  [
    {
      ground: ["3123", "2001"],
      items: ["F..S", "..B."],
      soft: [".#..", "...#"],
    },
    "DLRLLLU",
  ],
  [
    {
      ground: ["...2", "...0", "...2", "2131"],
      items: ["....", "....", "...F", "S^W."],
      wheels: [{ x: 1, y: 1, middle: 0, arms: "0312" }],
    },
    "1RR",
  ],
];

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights, `.` for a gap, with what is on it. */
const row = (
  ground: string,
  items: string,
  more: Partial<ComboData> = {},
): ComboData => ({ ground: [ground], items: [items], ...more });

const places = (all: readonly Boxed[]) => all.map(({ cell, z }) => [cell, z]);

/** Where the walkers are, then the boxes, after `moves`; null when refused. */
const placed = (data: ComboData, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(hallOf(data)), moves);
  const last = states.at(-1);
  return isLegal && last ? places([...last.walkers, ...last.boxes]) : null;
};

// ---- the same as each single type ---------------------------------------

/** A whole number from 0 up to, but without, `n`. */
type Int = (n: number) => number;

/** The walkers and how high they are, the boxes, the gems that are left. */
type Picture = [
  walkers: number[][],
  boxes: number[][],
  left: readonly number[],
];

/** How many boards of each type are played, and at most how many moves on each. */
const BOARDS = 2_000;
const MOVES = 60;

/**
 * Plays `data` in the game of a single type and, as `mine`, in this one, side
 * by side. Null when it is no level of that type, else how often `mechanic`
 * was used.
 */
type Versus = (
  data: ComboData,
  mine: ComboData,
  mechanic: Mechanic,
  int: Int,
) => number | null;

const versus =
  <Room, S>(
    parse: (data: unknown) => Room | null,
    game: (room: Room) => RoomGame<S>,
    show: (room: Room, state: S) => Picture,
    isLeftOut: (move: ComboMove, from: State) => boolean = () => false,
  ): Versus =>
  (data, mine, mechanic, int) => {
    const room = parse(data);
    if (!room) return null;
    const hall = hallOf(mine);
    const [a, b] = [gameOf(hall), game(room)];
    let [s, t] = [a.start, b.start];
    let uses = 0;
    let way = "";
    for (;;) {
      const moves = a.moves(s).filter((m) => !isLeftOut(m, s));
      const others = b.moves(t);
      const letters = (all: readonly { letter: string }[]) =>
        all.map((m) => m.letter).sort();
      const here: Picture = [
        s.walkers.map((o) => [o.cell, heightOf(hall, s, o)]),
        places(s.boxes),
        s.left,
      ];
      const got = JSON.stringify([letters(moves), a.isWon(s), here]);
      const want = JSON.stringify([letters(others), b.isWon(t), show(room, t)]);
      if (got !== want)
        expect(got, `${JSON.stringify(mine)} after "${way}"`).toBe(want);
      if (others.length === 0 || way.length === MOVES) return uses;
      // A thing that can be used is used every other time, else it is rare.
      const useful = others.filter((m) => m.isUse);
      const from = useful.length > 0 && int(2) === 0 ? useful : others;
      const next = from[int(from.length)];
      const move = moves.find((m) => m.letter === next.letter) as ComboMove;
      [s, t] = [move.state, next.state];
      way += next.letter;
      if (move.uses.includes(mechanic)) uses++;
    }
  };

type Single = {
  /** What lies in its rooms, beside a walker and a flag. */
  chars: string;
  /** Its crates in Challenge Rooms, where not `B`. */
  crate?: string;
  mechanic: Mechanic;
  /** What its data has beside the map; soft ground may be anywhere. */
  more?: (int: Int, w: number, h: number) => Partial<ComboData>;
  versus: Versus;
};

const SINGLES: Record<string, Single> = {
  climb: {
    chars: "B",
    mechanic: "crate",
    versus: versus(
      climb.parseBoard,
      (board): RoomGame<climb.State> => ({
        start: climb.startOf(board),
        key: () => "",
        moves: (s) =>
          DIRS.flatMap((letter) => {
            const r = climb.step(board, s, letter);
            return "state" in r
              ? [{ letter, state: r.state, isUse: r.kind === "push" }]
              : [];
          }),
        isWon: (s) => climb.isSolved(board, s),
      }),
      (board, s) => [
        [[s.at, climb.heightOf(board, s, s.at)]],
        places(s.crates),
        [],
      ],
    ),
  },
  water: {
    chars: "012G",
    mechanic: "water",
    more: (int) => ({ water: int(3) }),
    versus: versus(
      water.parsePool,
      (pool): RoomGame<water.State> => {
        const game = water.gameOf(pool);
        const valves = [...pool.items.keys()].filter(
          (cell) => water.valveOf(pool.items[cell]) !== null,
        );
        return {
          ...game,
          // Here each valve has a digit of its own.
          moves: (s) =>
            game.moves(s).map((m) => ({
              ...m,
              letter: m.isUse ? String(valves.indexOf(s.at) + 1) : m.letter,
            })),
        };
      },
      (pool, s) => [[[s.at, water.heightOf(pool, s.at, s.water)]], [], s.left],
      // Water Level alone never lets one climb.
      (move, from) =>
        !move.isUse && move.state.walkers[0].z > from.walkers[0].z,
    ),
  },
  magnet: {
    chars: "+-",
    mechanic: "magnet",
    versus: versus(magnet.parseHall, magnet.gameOf, (hall, s) => [
      [[s.at, topOf(hall, s.blocks, s.at)]],
      places(s.blocks),
      [],
    ]),
  },
  bubble: {
    chars: "B",
    crate: "O",
    mechanic: "bubble",
    versus: versus(bubble.parseLoft, bubble.gameOf, (loft, s) => [
      [[s.at, topOf(loft, s.crates, s.at)]],
      places(s.crates),
      [],
    ]),
  },
  wind: {
    chars: "WG",
    mechanic: "wind",
    versus: versus(wind.parseCliff, wind.gameOf, (cliff, s) => [
      [[s.at, wind.heightOf(cliff, s.at)]],
      [],
      s.left,
    ]),
  },
  rewind: {
    chars: "B",
    crate: "C",
    mechanic: "rewind",
    versus: versus(rewind.parseYard, rewind.gameOf, (yard, s) => [
      [[s.at, topOf(yard, s.crates, s.at)]],
      places(s.crates),
      [],
    ]),
  },
  lift: {
    chars: "BpPqQ",
    mechanic: "lift",
    more: (int) => ({ up: 1 + int(2) }),
    versus: versus(lift.parseHall, lift.gameOf, (hall, s) => [
      [[s.at, lift.heightIn(hall, s, s.at)]],
      places(s.crates),
      [],
    ]),
  },
  wheel: {
    chars: "G",
    mechanic: "wheel",
    more: (int, w, h) => ({
      wheels: [
        {
          x: 1 + int(w - 2),
          y: 1 + int(h - 2),
          middle: int(3),
          arms: Array.from({ length: 4 }, () => "-0123"[int(5)]).join(""),
        },
      ],
    }),
    versus: versus(wheel.parseHall, wheel.gameOf, (hall, s) => [
      [[s.at, wheel.heightsOf(hall, s.turns)[s.at]]],
      [],
      s.left,
    ]),
  },
  rails: {
    chars: "G",
    mechanic: "rails",
    more: (int, w, h) => ({
      rails: Array.from({ length: 1 + int(3) }, () => ({
        x: int(w),
        y: int(h),
        z: int(3),
        dir: rails.WAYS[int(5)],
        len: 1 + int(3),
      })),
    }),
    versus: versus(rails.parseYard, rails.gameOf, (yard, s) => {
      const blocks = rails.blocksOf(yard, s.gone);
      return [[[s.at, topOf(yard, blocks, s.at)]], places(blocks), s.left];
    }),
  },
  twins: {
    chars: "SF",
    mechanic: "twins",
    versus: versus(twins.parseStage, twins.gameOf, (_, s) => [
      places(s.walkers),
      [],
      [],
    ]),
  },
  sink: {
    chars: "G",
    mechanic: "sink",
    more: (int, w, h) => ({
      soft: Array.from({ length: h }, () =>
        Array.from({ length: w }, () => (int(4) === 0 ? "#" : ".")).join(""),
      ),
    }),
    versus: versus(sink.parseGround, sink.gameOf, (_, s) => [
      [[s.at, s.high[s.at]]],
      [],
      s.left,
    ]),
  },
};

/** A random room with things of one type; often no level of it. */
function roomOf({ chars, more }: Single, int: Int): ComboData {
  const [w, h] = [3 + int(4), 3 + int(4)];
  const parts = more?.(int, w, h) ?? {};
  const { wheels = [], soft = [] } = parts;
  const isUnder = (i: number) =>
    wheels.some(
      ({ x, y }) =>
        Math.abs((i % w) - x) <= 1 && Math.abs(Math.floor(i / w) - y) <= 1,
    );
  const isSoft = (i: number) => soft.join("")[i] === "#";
  const cells = [...Array(w * h).keys()];
  // Some rooms are flat, others all up and down.
  const plain = int(10);
  const ground = cells.map((i) => {
    if (isUnder(i)) return ".";
    return int(10) < plain ? Number(isSoft(i)) : int(4);
  });
  const free = cells.filter((i) => !isUnder(i) && !isSoft(i));
  const items = cells.map(() => ".");
  const all = ["S", "F"];
  for (let n = int(4); n >= 0; n--) all.push(chars[int(chars.length)]);
  for (const c of all.slice(0, free.length))
    items[free.splice(int(free.length), 1)[0]] = c;
  const cut = (of: readonly unknown[]) =>
    Array.from({ length: h }, (_, y) => of.slice(y * w, y * w + w).join(""));
  return { ground: cut(ground), items: cut(items), ...parts };
}

// ---- rooms that are no levels ---------------------------------------------

/** A flat room of 6x6 with these first rows of items. */
const flat = (items: readonly string[], more: object = {}) => ({
  ground: Array(6).fill("000000"),
  items: [...items, ...Array(6 - items.length).fill("......")],
  ...more,
});
/** The first row of a flat ground is `top`. */
const high = (top: string) => ({
  ground: [top, ...Array(5).fill("000000")],
});
const SF = "S....F";
const rail = (over: object = {}) => ({
  x: 1,
  y: 1,
  z: 0,
  dir: "R",
  len: 2,
  ...over,
});
const blocks = (...over: object[]) => ({ rails: over.map(rail) });
/** The turntable is in the middle of the rows 3 to 5, on the left. */
const turntable = (over: object = {}) => ({
  ground: [...Array(3).fill("000000"), ...Array(3).fill("...000")],
  wheels: [{ x: 1, y: 4, middle: 0, arms: "0-1-", ...over }],
});
const soft = (...rows: string[]) => ({
  soft: [...rows, ...Array(6 - rows.length).fill("......")],
});

/** Three crates, four blocks and `valves`, two of which make it nine digits. */
const nine = (valves: string) =>
  flat(["SOOO.F", valves], {
    water: 0,
    ...blocks(...[2, 3, 4, 5].map((y) => ({ y }))),
  });

describe("combo", () => {
  it.each(Object.entries(SINGLES))(
    "plays %s as its own type does",
    (name, single) => {
      const next = random(name);
      const int = (n: number) => Math.floor(next() * n);
      let [tried, boards, uses] = [0, 0, 0];
      // Of the rooms with lifts only one in seventy is a level.
      for (; boards < BOARDS && tried < 250_000; tried++) {
        const data = roomOf(single, int);
        const items = data.items.map((r) =>
          r.replaceAll("B", single.crate ?? "B"),
        );
        const used = single.versus(
          data,
          { ...data, items },
          single.mechanic,
          int,
        );
        if (used === null) continue;
        boards++;
        uses += used;
      }
      expect(boards).toBe(BOARDS);
      expect(uses).toBeGreaterThan(BOARDS / 4);
    },
  );

  it("accepts its own solution, which needs every mechanic", () => {
    const all = LEVELS.flatMap(([data]) => mechanicsOf(data));
    expect(new Set(all)).toEqual(new Set(MECHANICS));
    for (const [data, moves] of LEVELS) {
      expect(schema.safeParse(data).success).toBe(true);
      const found = solution(data)?.moves ?? "";
      expect(found).toHaveLength(moves.length);
      expect(play(data, found)).toEqual({ ok: true });
      expect(play(data, moves)).toEqual({ ok: true });
      expect(play(data, moves.slice(0, -1)).reason).toBe("not-solved");
      expect([direct(data), idle(data)]).toEqual([true, false]);
      expect(["home", "turned"]).toContain(seen(data));
    }
  });

  it("lifts a crate in a bubble with the water, and leaves it there", () => {
    // The valves let in 2 from the floor, and 0 from a cell that stays dry.
    const pool = row("00200", "S20OF", { water: 0 });
    expect(placed(pool, "R2")).toEqual([
      [1, 2],
      [3, 2],
    ]);
    expect(placed(pool, "R12")).toEqual([
      [1, 2],
      [3, 2],
    ]);
    expect(placed(pool, "R12R3")).toEqual([
      [2, 2],
      [3, 2],
    ]);
    // Without a bubble it goes down with the water.
    expect(placed(pool, "R2R3")).toEqual([
      [2, 2],
      [3, 0],
    ]);
    // Water that comes up to its foot only leaves it where it is.
    expect(placed(row("0000", "S1OF", { water: 0 }), "R12")).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  it("does not start a block with a crate or metal on its way", () => {
    for (const kind of "BOC+-")
      for (const z of [0, 2]) {
        const yard = (items: string, tap: string) =>
          placed(
            row("00000", items, {
              rails: [{ x: 3, y: 0, z, dir: "L", len: 2 }],
            }),
            tap,
          );
        // The crates of the digits come before the rail.
        const tap = "OC".includes(kind) ? "2" : "1";
        // On its last cell, on the one half way, and beside the rail.
        expect(yard(`S${kind}..F`, tap)).toBeNull();
        expect(yard(`S.${kind}.F`, tap)).toBeNull();
        expect(yard(`S...${kind}`, tap)).toEqual([
          [0, 0],
          [4, 0],
          [1, z],
        ]);
      }
  });

  it("glides over a gap and never ends in it", () => {
    expect(placed(row("3.100", "S..FW"), "R")).toEqual([[2, 1]]);
    // Before a wall one would drop, and so at the edge of the board.
    expect(placed(row("3.3000", "S..F.W"), "R")).toBeNull();
    expect(placed(row("003.", "WFS."), "R")).toBeNull();
    // Down to the ground while still over gaps.
    expect(placed(row("2...00", "S...FW"), "R")).toBeNull();
    // On foot, and without wings, it is a wall.
    expect(placed(row("1.100", "S..FW"), "R")).toBeNull();
    expect(placed(row("3.100", "S..F."), "R")).toBeNull();
  });

  it("presses no plate with a crate in a bubble", () => {
    // The plate is a step higher, so the crate in its bubble touches it.
    const hall = hallOf(row("101100", "SOp.PF", { up: 1 }));
    const raised = (moves: string) =>
      replayRoom(gameOf(hall), moves).states.at(-1);
    expect(raised("1R")).toMatchObject({
      up: 0,
      boxes: [{ cell: 2, z: 1 }],
      raised: [false],
    });
    expect(raised("1R1")).toMatchObject({
      up: -1,
      boxes: [{ cell: 2, z: 1 }],
      raised: [true],
    });
  });

  it("throws three steps up from a spring, not four, and not under water", () => {
    expect(placed(row("0030", "S>.F"), "R")).toEqual([[2, 3]]);
    // Metal on it makes four.
    expect(placed(row("0030", "S>+F"), "R")).toEqual([
      [1, 0],
      [2, 3],
    ]);
    const pool = (water: number) => row("1020", "S>.F", { water });
    expect(placed(pool(0), "R")).toEqual([[2, 2]]);
    expect(placed(pool(1), "R")).toEqual([[1, 1]]);
  });

  it("is idle when one of two mechanics is not needed", () => {
    const both: ComboData[] = [
      // The crate is the step to the flag; the spring throws nobody anywhere.
      { ground: ["0002", "0000"], items: ["SB.F", "v..."] },
      // The spring throws onto the flag; the crate stands aside.
      { ground: ["003", "000"], items: ["S>F", "..B"] },
    ];
    for (const data of both) {
      expect(schema.safeParse(data).success).toBe(true);
      expect(idle(data)).toBe(true);
    }
  });

  it.each<[reason: string, data: unknown]>([
    ["not-an-object", null],
    ["size", flat([SF], { soft: ["#....."] })],
    ["bad-character", flat([SF], soft("x....."))],
    ["too-many-soft", flat([SF], soft("......", "######", "###..."))],
    [
      "wheel-count",
      flat([SF], { wheels: Array(2).fill(turntable().wheels[0]) }),
    ],
    ["bad-wheel", flat([SF], { wheels: [null] })],
    ["too-many-S", flat(["SSS..F"])],
    ["too-many-G", flat([SF, "GGGG.."])],
    ["too-many-W", flat([SF, "WWW..."])],
    ["wheel-off-board", flat([SF], turntable({ x: 0 }))],
    ["bad-middle", flat([SF], turntable({ middle: 3 }))],
    ["bad-arms", flat([SF], turntable({ arms: "0-4-" }))],
    ["no-arms", flat([SF], turntable({ arms: "----" }))],
    ["rail-count", flat([SF], blocks({}, {}, {}, {}, {}))],
    ["bad-rail", flat([SF], { rails: [null] })],
    ["rail-off-board", flat([SF], blocks({ x: 6 }))],
    ["rail-off-board", flat([SF], blocks({ x: 4 }))],
    ["bad-foot", flat([SF], blocks({ z: 3 }))],
    ["bad-way", flat([SF], blocks({ dir: "v" }))],
    ["bad-length", flat([SF], blocks({ len: 4 }))],
    ["bad-length", flat([SF], blocks({ dir: "^", len: 3 }))],
    ["rail-too-high", flat([SF], blocks({ dir: "^", z: 1 }))],
    ["too-many-boxes", flat([SF, "BO+-.."])],
    ["too-many-valves", flat([SF, "0120.."], { water: 0 })],
    ["too-many-springs", flat([SF, "^>v..."])],
    ["too-many-lifts", flat([SF, "pPPqQQ", "B....."], { up: 1 })],
    ["flag-count", flat(["SS...F", "BO...."])],
    ["plate-without-lift", flat([SF, "Bp...."])],
    ["plate-without-lift", flat([SF, "BP...."], { up: 1 })],
    ["plate-without-lift", flat([SF, "BpQ..."], { up: 1 })],
    ["bad-water", flat([SF, "1B...."])],
    ["bad-water", flat([SF, "1B...."], { water: 3 })],
    ["bad-water", flat([SF, "OB...."], { water: 0 })],
    ["bad-up", flat([SF, "pPB..."])],
    ["bad-up", flat([SF, "pPB..."], { up: 3 })],
    ["bad-up", flat([SF, "OB...."], { up: 1 })],
    ["bad-ground", flat([SF, "OB...."], high("00.000"))],
    ["bad-ground", flat([SF], { wheels: turntable().wheels })],
    ["item-on-wheel", flat([SF, "......", "......", "B....."], turntable())],
    ["item-on-soft", flat([SF, "B....."], soft("......", "#....."))],
    [
      "soft-on-wheel",
      flat([SF], {
        ...turntable(),
        ...soft("......", "......", "......", "#....."),
      }),
    ],
    ["item-on-rail", flat([SF, "...B.."], blocks({}))],
    [
      "soft-on-rail",
      flat([SF], { ...blocks({}), ...soft("......", "...#..") }),
    ],
    ["rail-on-wheel", flat([SF], { ...turntable(), ...blocks({ dir: "D" }) })],
    ["rails-cross", flat([SF], blocks({}, { x: 3, z: 1, dir: "D" }))],
    [
      "rail-in-floor",
      flat([SF], { ...high("003000"), ...blocks({ y: 0, len: 1 }) }),
    ],
    ["box-too-high", flat(["SBO..F"], high("030000"))],
    ["lift-too-high", flat(["SPpB.F"], { ...high("020000"), up: 2 })],
    ["start-under-water", flat(["S2B..F"], { ...high("100000"), water: 2 })],
    ["too-many-taps", nine("120...")],
    ["not-together", flat(["SS+.FF"])],
    ["not-together", flat(["SSW.FF"])],
    ["not-together", flat(["S1...F"], { ...turntable(), water: 0 })],
    ["lift-without-weight", flat(["SpP>.F"], { up: 1 })],
    ["mechanic-count", flat(["S.B..F"])],
    ["mechanic-count", flat(["SBOC>F", "W....."], soft("......", ".#...."))],
  ])("refuses a room: %s", (reason, data) => {
    expect(levelProblem(data)).toBe(reason);
    expect(schema.safeParse(data).success).toBe(false);
  });

  it("takes a room that is just within the limits", () => {
    for (const data of [
      // The water is as high as the floor of the walker.
      flat(["S2B..F"], { ...high("100000"), water: 1 }),
      nine("12...."),
      // Five mechanics.
      flat(["SBOC>F", "W....."]),
      // A crate, a lift and a block as high as they may be.
      flat(["SPpBCF"], { ...high("010220"), up: 2, ...blocks({ z: 2 }) }),
    ])
      expect(levelProblem(data)).toBeUndefined();
  });
});
