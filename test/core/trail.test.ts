import { describe, expect, it } from "vitest";
import { canonical } from "../../src/core/canonical.ts";
import type { Level } from "../../src/core/level.ts";
import { schema, unique, verify } from "../../src/core/types/trail.ts";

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
