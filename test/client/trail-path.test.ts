import { describe, expect, it } from "vitest";
import e01 from "../../levels/trail/t-e01.json";
import h01 from "../../levels/trail/t-h01.json";
import m01 from "../../levels/trail/t-m01.json";
import { TAIL_SLACK, tailPoint } from "../../src/client/board/pathStyle.ts";
import {
  canStep,
  enter,
  full,
  nextHint,
  type Path,
  undo,
} from "../../src/client/types/trail/path.ts";
import { check, type TrailData } from "../../src/core/types/trail-sim.ts";

const LEVELS = { "t-e01": e01, "t-m01": m01, "t-h01": h01 };

const D: TrailData = {
  w: 3,
  h: 3,
  clues: [
    { x: 0, y: 0, n: 1 },
    { x: 2, y: 2, n: 2 },
  ],
  walls: [{ x: 1, y: 0, side: "d" }],
};

const play = (data: TrailData, cells: [number, number][]): Path =>
  cells.reduce<Path>((p, c) => enter(data, p, c), []);

describe("trail path reducer", () => {
  it("starts only on clue 1", () => {
    expect(enter(D, [], [1, 1])).toEqual([]);
    expect(enter(D, [], [0, 0])).toEqual([[0, 0]]);
  });

  it("extends over a legal neighbour", () => {
    expect(
      play(D, [
        [0, 0],
        [1, 0],
      ]),
    ).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("is blocked by a wall, a diagonal and the next clue out of order", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(enter(D, p, [1, 1])).toBe(p);
    expect(enter(D, p, [2, 1])).toBe(p);
    const q = play(D, [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
    expect(enter(D, q, [2, 2])).toHaveLength(5);
  });

  it("backtracks to a cell already on the path", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ]);
    expect(enter(D, p, [1, 0])).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("continues from the end and ignores the head cell", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(enter(D, p, [1, 0])).toBe(p);
    expect(enter(D, p, [2, 0])).toHaveLength(3);
  });

  it("undoes one step at a time", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(undo(p)).toEqual([[0, 0]]);
    expect(undo([])).toEqual([]);
  });

  it("detects a full board", () => {
    const p = play(D, [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 1],
      [2, 1],
      [2, 0],
      [1, 0],
    ]);
    expect(full(D, p)).toBe(false);
    expect(full(D, [...p, [2, 2]])).toBe(true);
  });
});

describe("trail levels through the reducer", () => {
  for (const id of ["t-e01", "t-m01", "t-h01"]) {
    it(`solves ${id} to a core-verified path`, () => {
      const level = LEVELS[id as keyof typeof LEVELS] as {
        data: TrailData;
      };
      const data = level.data;
      const start = data.clues.find((c) => c.n === 1);
      if (!start) throw new Error("no clue 1");
      // Depth-first search that moves only through the reducer.
      const dirs: [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      const go = (p: Path): Path | undefined => {
        if (full(data, p)) return check(data, p).ok ? p : undefined;
        const [hx, hy] = p[p.length - 1] as [number, number];
        for (const [dx, dy] of dirs) {
          const n = enter(data, p, [hx + dx, hy + dy]);
          if (n.length === p.length + 1) {
            const r = go(n);
            if (r) return r;
          }
        }
        return undefined;
      };
      const solved = go(enter(data, [], [start.x, start.y]));
      expect(solved).toBeDefined();
      expect(check(data, solved)).toEqual({ ok: true });
    });
  }
});

describe("trail hints", () => {
  for (const id of ["t-e01", "t-m01", "t-h01"]) {
    const data = (LEVELS[id as keyof typeof LEVELS] as { data: TrailData })
      .data;

    it(`${id}: hints from empty reach a core-verified path`, () => {
      let p: Path = [];
      for (let i = 0; i < data.w * data.h && !full(data, p); i++) {
        const n = nextHint(data, p);
        expect(n).toHaveLength(Math.max(p.length, 1) + 1);
        p = n;
      }
      expect(full(data, p)).toBe(true);
      expect(check(data, p)).toEqual({ ok: true });
      expect(nextHint(data, p)).toBe(p);
    });

    it(`${id}: a hint repairs a path that went wrong`, () => {
      // Follow the hints until a legal step off the solution exists, take it,
      // then one hint must cut the wrong step and add the right one.
      const dirs: [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      let good: Path = nextHint(data, []);
      while (!full(data, good)) {
        const right = nextHint(data, good);
        const [hx, hy] = good[good.length - 1] as [number, number];
        const wrong = dirs
          .map(([dx, dy]) => enter(data, good, [hx + dx, hy + dy]))
          .find(
            (n) =>
              n.length === good.length + 1 &&
              String(n[good.length]) !== String(right[good.length]),
          );
        if (wrong) {
          expect(nextHint(data, wrong)).toEqual(right);
          expect(nextHint(data, [...wrong.slice(0, 1)])).toEqual(
            right.slice(0, 2),
          );
          return;
        }
        good = right;
      }
      throw new Error("no legal wrong step on the whole path");
    });
  }

  it("starts at clue 1 and adds the second cell", () => {
    const e = LEVELS["t-e01"].data as TrailData;
    const one = e.clues.find((c) => c.n === 1);
    const p = nextHint(e, []);
    expect(p).toHaveLength(2);
    expect(p[0]).toEqual([one?.x, one?.y]);
  });
});

describe("trail drag tail", () => {
  it("may reach a legal next cell or the previous cell only", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(canStep(D, p, [2, 0])).toBe(true);
    expect(canStep(D, p, [0, 0])).toBe(true); // previous: retract
    expect(canStep(D, p, [1, 1])).toBe(false); // wall below (1, 0)
    expect(canStep(D, p, [1, -1])).toBe(false); // off the board
    expect(canStep(D, [], [0, 0])).toBe(false);
    const q = play(D, [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]);
    expect(canStep(D, q, [0, 0])).toBe(false); // on the path, not previous
  });

  // Walk a finger along `route` in small steps through the reducer and the
  // tail; returns the largest jump of the tail's tip and the final path.
  const trace = (data: TrailData, route: [number, number][], step: number) => {
    const [sx, sy] = route[0] as [number, number];
    let path: Path = enter(data, [], [Math.floor(sx), Math.floor(sy)]);
    let tip: { x: number; y: number } | undefined;
    let biggest = 0;
    let offFinger = 0;
    for (let i = 1; i < route.length; i++) {
      const [ax, ay] = route[i - 1] as [number, number];
      const [bx, by] = route[i] as [number, number];
      const n = Math.round(Math.hypot(bx - ax, by - ay) / step);
      for (let k = 0; k <= n; k++) {
        const p = { x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n };
        path = enter(data, path, [Math.floor(p.x), Math.floor(p.y)]);
        const head = path[path.length - 1] as [number, number];
        const cur = path;
        const next = tailPoint(
          head,
          p,
          (c) => canStep(data, cur, c),
          cur[cur.length - 2],
        );
        if (tip)
          biggest = Math.max(
            biggest,
            Math.hypot(next.x - tip.x, next.y - tip.y),
          );
        offFinger = Math.max(offFinger, Math.hypot(next.x - p.x, next.y - p.y));
        tip = next;
      }
    }
    return { biggest, offFinger, path };
  };
  const OPEN: TrailData = {
    w: 4,
    h: 4,
    clues: [
      { x: 0, y: 0, n: 1 },
      { x: 3, y: 3, n: 2 },
    ],
  };
  const STEP = 0.02;
  // Continuous: the tip never moves more than twice the finger (the slack
  // catches up at that rate), and never by a whole jump.
  const MAX_JUMP = 2 * STEP + 1e-9;

  it("follows the finger across commits, a turn and backtracks", () => {
    // Right along row 0, down a column, then back up and left.
    const r = trace(
      OPEN,
      [
        [0.5, 0.5],
        [2.5, 0.5],
        [2.5, 2.5],
        [2.5, 0.5],
        [1.5, 0.5],
      ],
      STEP,
    );
    expect(r.biggest).toBeLessThanOrEqual(MAX_JUMP);
    // On the line the tip is where the finger is, but for the first slack.
    expect(r.offFinger).toBeLessThanOrEqual(TAIL_SLACK + 1e-9);
    expect(r.path).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("never flips sideways when the hand drifts off the centre line", () => {
    for (const off of [0.1, 0.2, TAIL_SLACK]) {
      const forward = trace(
        OPEN,
        [
          [0.5, 0.5 + off],
          [3.4, 0.5 + off],
          [0.6, 0.5 - off],
        ],
        STEP,
      );
      expect(forward.biggest).toBeLessThanOrEqual(MAX_JUMP);
      expect(forward.path).toEqual([[0, 0]]);
    }
  });
});
