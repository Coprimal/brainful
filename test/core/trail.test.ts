import { describe, expect, it } from "vitest";
import e01 from "../../levels/trail/t-e01.json";
import h01 from "../../levels/trail/t-h01.json";
import m01 from "../../levels/trail/t-m01.json";
import { canonical } from "../../src/core/canonical.ts";
import { random } from "../../src/core/economy/daily.ts";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, unique, verify } from "../../src/core/types/trail.ts";
import type { Cell, TrailData, Wall } from "../../src/core/types/trail-sim.ts";
import { settle, solve } from "../../src/core/types/trail-solve.ts";

// 3x3, clue 1 at the top-left, clue 2 at the bottom-left; snake path.
const DATA = {
  w: 3,
  h: 3,
  clues: [
    { x: 0, y: 0, n: 1 },
    { x: 0, y: 2, n: 2 },
  ],
};
const level = (data: unknown) => ({ data }) as unknown as Level;
const SNAKE = [
  [0, 0],
  [1, 0],
  [2, 0],
  [2, 1],
  [1, 1],
  [0, 1],
  [0, 2],
];

describe("trail", () => {
  it("accepts a valid path", () => {
    const data = { ...DATA, clues: [DATA.clues[0], { x: 2, y: 2, n: 2 }] };
    const path = [...SNAKE.slice(0, 6), [0, 2], [1, 2], [2, 2]];
    expect(verify(level(data), { path })).toEqual({ ok: true });
  });

  it("rejects an out-of-order clue", () => {
    const data = {
      ...DATA,
      clues: [
        { x: 0, y: 0, n: 1 },
        { x: 2, y: 0, n: 3 },
        { x: 2, y: 1, n: 2 },
      ],
    };
    const path = [...SNAKE.slice(0, 4)];
    expect(verify(level(data), { path }).reason).toBe("clue-order");
  });

  it("solves unique and multiple boards", () => {
    const single = { ...DATA, clues: [DATA.clues[0], { x: 2, y: 2, n: 2 }] };
    expect(unique({ ...single, walls: [{ x: 0, y: 0, side: "d" }] })).toBe(
      "unique",
    );
    expect(unique(single)).toBe("multiple");
  });

  it("reads the same board the same way, whatever the order of its lists", () => {
    const walls = [
      { x: 1, y: 0, side: "d" },
      { x: 0, y: 1, side: "r" },
      { x: 0, y: 1, side: "d" },
    ];
    const text = (data: unknown) => canonical(schema.parse(data));
    const board = text({ ...DATA, walls });
    expect(
      text({
        walls: [...walls].reverse(),
        clues: [...DATA.clues].reverse(),
        h: 3,
        w: 3,
      }),
    ).toBe(board);
    expect(text({ ...DATA, walls: walls.slice(1) })).not.toBe(board);
    expect(text({ ...DATA, walls: [] })).toBe(text(DATA));
  });
});

describe("trail direct", () => {
  it("holds for the easy level, not for the medium and the hard one", () => {
    expect([e01, m01, h01].map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("does not hold for a board of easy size that needs a guess", () => {
    const clues = [
      { x: 2, y: 2, n: 1 },
      { x: 3, y: 1, n: 2 },
      { x: 2, y: 0, n: 3 },
      { x: 1, y: 2, n: 4 },
    ];
    expect(unique({ w: 4, h: 4, clues })).toBe("unique");
    expect(direct({ w: 4, h: 4, clues })).toBe(false);
  });

  it("knows the walls", () => {
    const clues = [
      { x: 0, y: 0, n: 1 },
      { x: 2, y: 2, n: 2 },
    ];
    expect(direct({ w: 3, h: 3, clues })).toBe(false);
    const walls = [{ x: 0, y: 0, side: "d" }];
    expect(direct({ w: 3, h: 3, clues, walls })).toBe(true);
  });

  it("says no to a board without a solution, and to no board", () => {
    // The path would have to begin and end on cells of the other color.
    const clues = [
      { x: 1, y: 0, n: 1 },
      { x: 1, y: 2, n: 2 },
    ];
    expect(unique({ w: 3, h: 3, clues })).toBe("none");
    expect(direct({ w: 3, h: 3, clues })).toBe(false);
    expect(direct(null)).toBe(false);
  });

  // The rules of settle, one side at a time: whether the path crosses each
  // side that they settle.
  const settledSides = ({ w, h, clues, walls = [] }: TrailData) => {
    const numbers = new Map(clues.map((c) => [`${c.x},${c.y}`, c.n]));
    const shut = new Set(
      walls.map(({ x, y, side }) =>
        side === "r" ? `${x},${y} ${x + 1},${y}` : `${x},${y} ${x},${y + 1}`,
      ),
    );
    const cells = Array.from({ length: w * h }, (_, i) => [i % w, (i / w) | 0]);
    const sides = cells
      .flatMap(([x = 0, y = 0]) => [
        ...(x + 1 < w ? [`${x},${y} ${x + 1},${y}`] : []),
        ...(y + 1 < h ? [`${x},${y} ${x},${y + 1}`] : []),
      ])
      .filter((side) => !shut.has(side));
    const settled = new Map<string, boolean>();
    /** The cells joined to this one, in order from one end; [] for a loop. */
    const pieceOf = (cell: string, crossed: string[]): string[] => {
      const joined = (at: string) =>
        crossed
          .filter((side) => side.split(" ").includes(at))
          .map((side) => side.split(" ").find((c) => c !== at) as string);
      const all = [cell];
      for (const at of all)
        all.push(...joined(at).filter((to) => !all.includes(to)));
      const end = all.find((at) => joined(at).length < 2);
      const piece = end === undefined ? [] : [end];
      for (const at of piece)
        piece.push(...joined(at).filter((to) => !piece.includes(to)));
      return piece;
    };
    const fits = (side: string): boolean => {
      const crossed = sides.filter((s) => s === side || settled.get(s));
      const piece = pieceOf(side.split(" ")[0] as string, crossed);
      const met = piece.flatMap((cell) => numbers.get(cell) ?? []);
      if ((met[0] ?? 0) > (met[1] ?? 99)) met.reverse();
      return (
        piece.length > 0 &&
        met.every((n, i) => n === (met[0] as number) + i) &&
        (met.length < clues.length || piece.length === w * h)
      );
    };
    const more = (): [string[], boolean] | undefined => {
      for (const cell of cells.map(String)) {
        const n = numbers.get(cell);
        const all = sides.filter((side) => side.split(" ").includes(cell));
        const open = all.filter((side) => !settled.has(side));
        const wanted =
          (n === 1 || n === clues.length ? 1 : 2) -
          all.filter((side) => settled.get(side)).length;
        if (open.length > 0 && wanted === 0) return [open, false];
        if (open.length > 0 && wanted === open.length) return [open, true];
      }
      const bad = sides.find((side) => !settled.has(side) && !fits(side));
      return bad === undefined ? undefined : [[bad], false];
    };
    for (let news = more(); news; news = more())
      for (const side of news[0]) settled.set(side, news[1]);
    const from = [...numbers].find(([, n]) => n === 1)?.[0] as string;
    const path = pieceOf(
      from,
      sides.filter((side) => settled.get(side)),
    );
    return {
      settled,
      open: sides.length - settled.size,
      path: path[0] === from ? path : path.reverse(),
    };
  };

  it("never settles a side wrongly", () => {
    const next = random("trail direct");
    const pick = <T>(list: readonly T[]) =>
      list[Math.floor(next() * list.length)] as T;
    const seen = { unique: 0, direct: 0 };
    for (let k = 0; k < 3000; k++) {
      // A random walk; most of them do not reach every cell.
      const cells = Array.from({ length: 16 }, (_, i): Cell => [i % 4, i >> 2]);
      const path = [pick(cells)];
      for (;;) {
        const [x, y] = path.at(-1) as Cell;
        const free = cells.filter(
          ([a, b]) =>
            Math.abs(a - x) + Math.abs(b - y) === 1 &&
            !path.some(([p, q]) => p === a && q === b),
        );
        if (free.length === 0) break;
        path.push(pick(free));
      }
      if (path.length < cells.length) continue;
      const clues = path
        .filter((_, i) => i === 0 || i === path.length - 1 || next() < 0.25)
        .map(([x, y], i) => ({ x, y, n: i + 1 }));
      const walls: Wall[] = k % 3 ? [] : [{ x: pick([0, 1]), y: 1, side: "d" }];
      const data: TrailData = { w: 4, h: 4, clues, walls };
      const isDirect = direct(data);
      if (isDirect) seen.direct++;
      if (unique(data) !== "unique") {
        expect(isDirect, JSON.stringify(data)).toBe(false);
        continue;
      }
      seen.unique++;
      const answer = (solve(data) as Cell[]).map(String);
      const { settled, open, path: start } = settledSides(data);
      for (const [side, crossed] of settled) {
        const [a, b] = side.split(" ").map((cell) => answer.indexOf(cell));
        expect(Math.abs((a as number) - (b as number)) === 1, side).toBe(
          crossed,
        );
      }
      expect(settle(data).open).toBe(open);
      expect(settle(data).path.map(String)).toEqual(start);
      expect(answer.slice(0, start.length)).toEqual(start);
    }
    expect(seen.direct).toBeGreaterThan(50);
    expect(seen.unique).toBeGreaterThan(seen.direct);
  });
});
