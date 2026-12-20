import { describe, expect, it } from "vitest";
import { moveFocus } from "../../src/client/board/keys.ts";

describe("moveFocus", () => {
  const corners = [
    { x: 0, y: 0 },
    { x: 3, y: 0 },
    { x: 0, y: 2 },
    { x: 3, y: 2 },
  ];
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  const d: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  for (const from of corners)
    for (const key of keys)
      it(`clamps ${key} at (${from.x},${from.y})`, () => {
        const [dx, dy] = d[key];
        expect(moveFocus(from, key, 4, 3)).toEqual({
          x: Math.min(3, Math.max(0, from.x + dx)),
          y: Math.min(2, Math.max(0, from.y + dy)),
        });
      });
  it("returns null for other keys", () => {
    expect(moveFocus({ x: 1, y: 1 }, "a", 4, 3)).toBeNull();
    expect(moveFocus({ x: 1, y: 1 }, "toString", 4, 3)).toBeNull();
  });
});
