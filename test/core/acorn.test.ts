import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { direct, flaw, solution, verify } from "../../src/core/types/acorn.ts";
import {
  type AcornData,
  apply,
  check,
  copy,
  type Move,
  replay,
  type State,
  settle,
  start,
  step,
} from "../../src/core/types/acorn-sim.ts";
import { advice, finish } from "../../src/core/types/acorn-solve.ts";

// Two ropes: the long one, once alone, swings the acorn over the gem and back
// above the basket.
const SWING: AcornData = {
  ropes: [
    [120, 60, 228],
    [180, 60, 184],
  ],
  rings: [],
  bubbles: [],
  fans: [],
  gems: [[80, 280]],
  basket: [160, 440],
  solution: [
    [0, "c1"],
    [223, "c0"],
  ],
};
// Every toy once.
const TOYS: AcornData = {
  ropes: [
    [240, 60, 160],
    [140, 40, 80],
  ],
  rings: [[160, 260, 60]],
  bubbles: [[160, 320]],
  fans: [[220, "left"]],
  gems: [[240, 240]],
  basket: [220, 440],
  solution: [
    [0, "c1"],
    [164, "c0"],
    [380, "f0"],
    [57, "p"],
    [99, "c2"],
  ],
};
// One long rope in front of a fan.
const LONG: AcornData = {
  ropes: [[180, 20, 400]],
  rings: [],
  bubbles: [],
  fans: [[400, "left"]],
  gems: [],
  basket: [20, 20],
  solution: [[0, "c0"]],
};
// The bubble has to be popped in the swing, and only one first cut leads on.
const ORDER: AcornData = {
  ropes: [
    [180, 60, 152],
    [60, 80, 216],
    [260, 60, 141],
  ],
  rings: [[180, 120, 90]],
  bubbles: [[180, 200]],
  fans: [],
  gems: [[140, 220]],
  basket: [180, 440],
  solution: [
    [0, "c1"],
    [54, "c2"],
    [116, "p"],
    [461, "c0"],
    [46, "c3"],
  ],
};
// Cuts at rests win and never lose; the ring is a net for hasty ones.
const NET: AcornData = {
  ropes: [
    [180, 60, 134],
    [200, 20, 179],
  ],
  rings: [[200, 320, 80]],
  bubbles: [],
  fans: [],
  gems: [[180, 360]],
  basket: [200, 440],
  solution: [
    [0, "c0"],
    [365, "c1"],
    [125, "c2"],
  ],
};

const tried = (data: AcornData, moves: unknown) =>
  verify({ data } as unknown as Level, { moves });

describe("acorn verify", () => {
  it("accepts the stored moves, not the same with a cut too early", () => {
    expect(tried(SWING, solution(SWING)?.moves)).toEqual({ ok: true });
    const early: Move[] = [
      [0, "c1"],
      [150, "c0"],
    ];
    expect(tried(SWING, early)).toEqual({ ok: false, reason: "lost" });
  });

  it("refuses moves that are impossible, too late, too many or after the win", () => {
    const [first, last] = SWING.solution;
    const refused: [AcornData, unknown][] = [
      [SWING, [first, [9, "c1"]]],
      [SWING, [first, [9, "p"]]],
      [SWING, [first, [9, "f0"]]],
      [
        TOYS,
        [
          [0, "f0"],
          [53, "f0"],
        ],
      ],
      [SWING, [[1, "c1"], last]],
      [SWING, [first, [3_601, "c0"]]],
      // At its last tick the acorn is in the basket, and the fan is free.
      [TOYS, [...TOYS.solution, [37, "f0"]]],
      // A swing takes 1,146 ticks: only the last one goes over 20,000.
      [LONG, [[0, "f0"], ...Array(17).fill([1_146, "f0"])]],
    ];
    for (const [data, moves] of refused)
      expect(tried(data, moves), JSON.stringify(moves)).toEqual({
        ok: false,
        reason: "refused",
      });
    for (const moves of [
      ...["x", "f9", "c01", " c1", "p1", "c", ""].map((a) => [[0, a], last]),
      [[-1, "c1"], last],
      [first, [22.5, "c0"]],
      [first, [Number.POSITIVE_INFINITY, "c0"]],
      Array(31).fill(first),
      Array(100_000).fill(first),
      [[0]],
      null,
    ])
      expect(tried(SWING, moves).reason).toBe("invalid-submission");
  });
});

describe("acorn movement", () => {
  // Every stored solution rests on the numbers of the movement: once levels
  // are public, a change that fails here breaks them.
  it("gives the very same place and ticks, with every toy at work", () => {
    const { outcome, state, still } = replay(TOYS, TOYS.solution);
    expect(outcome).toBe("solved");
    expect(still).toEqual([true, false, true, false, false]);
    expect([state.rings, state.bubbles, state.gems]).toEqual([
      [false],
      [false],
      [false],
    ]);
    expect(state.x).toBe(244.4950551953836);
    expect(state.y).toBe(427.09306786267064);
    expect(state.ticks).toBe(737);
  });

  it("hangs in the very same state whatever the order of the cuts", () => {
    // Two ropes go, the ring's comes: the third and that one hold the acorn.
    const data: AcornData = {
      ropes: [
        [160, 60, 140],
        [260, 40, 180],
        [300, 60, 220],
      ],
      rings: [[220, 240, 60]],
      bubbles: [],
      fans: [],
      gems: [],
      basket: [180, 440],
      solution: [[0, "c0"]],
    };
    const [a, b] = [
      ["c0", "c1"],
      ["c1", "c0"],
    ].map(([one, two]) =>
      replay(data, [
        [0, one],
        [60, two],
      ]),
    );
    expect(a.outcome).toBe("stopped");
    expect(a.state.ropes.map(Boolean)).toEqual([false, false, true, true]);
    expect(a.state.ticks).not.toBe(b.state.ticks);
    const { ticks, wait } = a.state;
    expect({ ...b.state, ticks, wait }).toEqual(a.state);
  });
});

/** Does what `advice` says, after the first moves given; back when told. */
function follow(d: AcornData, first: string[]) {
  let s = start(d);
  let moves: Move[] = [];
  let backs = 0;
  /** What to go back to: the acorn at rest, before each action there. */
  const saved: { s: State; moves: Move[] }[] = [];
  const act = (action: string) => {
    if (s.out === "rest") saved.push({ s: copy(s), moves: [...moves] });
    moves.push([s.wait, action]);
    expect(apply(d, s, action)).toBe(true);
  };
  for (const action of first) {
    act(action);
    settle(d, s);
  }
  for (let n = 0; n < 20; n++) {
    const hint = finish(advice(d, s));
    if (hint.kind === "wait") break;
    if (hint.kind === "back") {
      backs++;
      const rest = saved.pop();
      if (!rest) break;
      ({ s, moves } = rest);
      continue;
    }
    if (hint.at) while (s.ticks < hint.at.tick) step(d, s);
    else settle(d, s);
    act(hint.action);
  }
  return { backs, result: check(d, moves) };
}

describe("acorn advice", () => {
  it("leads to the basket from the start and after a wrong first cut", () => {
    const won = { ok: true };
    expect(follow(SWING, [])).toEqual({ backs: 0, result: won });
    expect(follow(ORDER, [])).toEqual({ backs: 0, result: won });
    // Neither loses, and neither leads on.
    expect(follow(ORDER, ["c0"])).toEqual({ backs: 1, result: won });
    expect(follow(ORDER, ["c2"])).toEqual({ backs: 1, result: won });
  });

  it("names a place at least 72 ticks ahead, or says go back", () => {
    const s = start(SWING);
    apply(SWING, s, "c1");
    const kinds = new Set<string>();
    for (; s.out === "move"; step(SWING, s)) {
      if (s.wait % 8) continue;
      const hint = finish(advice(SWING, s));
      kinds.add(hint.kind);
      if (hint.kind !== "act") continue;
      const { action, at } = hint;
      if (!at) throw new Error("this cut can't wait for the rest");
      expect(at.tick - s.ticks).toBeGreaterThanOrEqual(72);
      // The mark is where the acorn is then, and a little late still does.
      const late = copy(s);
      while (late.ticks < at.tick) step(SWING, late);
      expect([late.x, late.y]).toEqual([at.x, at.y]);
      for (let n = 0; n < 12; n++) step(SWING, late);
      apply(SWING, late, action);
      settle(SWING, late);
      expect(late.out).toBe("solved");
    }
    expect([...kinds].sort()).toEqual(["act", "back"]);
  });
});

describe("acorn level checks", () => {
  it("calls a level direct when no cut needs timing and haste rarely loses", () => {
    expect(direct(NET)).toBe(true);
    // Its first rope loses: that is a choice, not a moment.
    const choice: AcornData = {
      ropes: [
        [110, 30, 179],
        [310, 120, 139],
      ],
      rings: [[110, 240, 70]],
      bubbles: [],
      fans: [],
      gems: [[100, 330]],
      basket: [110, 440],
      solution: [[0, "c1"]],
    };
    expect(check(choice, [[0, "c0"]])).toMatchObject({ reason: "lost" });
    expect(direct(choice)).toBe(true);
    // It can't be won from rests alone.
    expect(direct(SWING)).toBe(false);
    // The right cuts win at rests, but done too early they often lose.
    const hasty: AcornData = {
      ropes: [
        [140, 60, 120],
        [260, 60, 170],
      ],
      rings: [[200, 300, 70]],
      bubbles: [],
      fans: [],
      gems: [[260, 340]],
      basket: [220, 440],
      solution: [[0, "c0"]],
    };
    expect(direct(hasty)).toBe(false);
  });

  it("finds no flaw in fair levels, with timing and without", () => {
    expect([SWING, ORDER, NET].map(flaw)).toEqual([null, null, null]);
  });

  it.each<[string, AcornData, Partial<AcornData>]>([
    ["move 2 (c0) comes 260 ticks after", SWING, { solution: cutAt(260) }],
    ["move 2 (c0) fails 32 ticks earlier", SWING, { solution: cutAt(180) }],
    ["the pin at 60,80 and the gem at 80,100", ORDER, { gems: [[80, 100]] }],
    [
      "the rope c1 runs over the pin of c0",
      NET,
      {
        ropes: [
          [180, 80, 114],
          [181, 20, 179],
        ],
      },
    ],
    ["not use the bubble at 40,200", NET, { bubbles: [[40, 200]] }],
    ["not use the fan f0", NET, { fans: [[200, "left"]] }],
    [
      "move 2 (c1) need not be timed",
      NET,
      {
        solution: [
          [0, "c0"],
          [200, "c1"],
          [496, "c2"],
        ],
      },
    ],
  ])("names a flaw: %s", (words, data, change) => {
    expect(flaw({ ...data, ...change })).toContain(words);
  });
});

/** The moves of SWING with another wait. */
function cutAt(wait: number): Move[] {
  return [
    [0, "c1"],
    [wait, "c0"],
  ];
}
