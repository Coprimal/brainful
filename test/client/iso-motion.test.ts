import { describe, expect, it } from "vitest";
import {
  advance,
  between,
  type Spot,
  send,
  shown,
  type Track,
} from "../../src/client/board/isoTurn.ts";

const at = (x: number, y: number, z: number): Spot => ({ x, y, z });
const rest = (spot: Spot): Track => ({ at: spot, todo: [], f: 0 });

describe("a step on a 3D board", () => {
  it("never runs into the block it climbs or falls from", () => {
    for (const room of [0.05, 0.2])
      for (const z of [0, 1, 2, 3])
        for (let f = 0; f <= 1.0001; f += 0.01) {
          // From cell 0, one step high, to cell 1; the piece starts `room` in.
          const p = between(at(0, 0, 1), at(1, 0, z), Math.min(1, f), room);
          if (p.x < 1 - room - 1e-9) expect(p.z).toBeGreaterThanOrEqual(1);
          if (p.x > room + 1e-9) expect(p.z).toBeGreaterThanOrEqual(z);
        }
    expect(between(at(0, 0, 3), at(0, 1, 0), 1, 0.2)).toEqual(at(0, 1, 0));
    expect(between(at(0, 0, 0), at(0, 1, 3), 0, 0.2)).toEqual(at(0, 0, 0));
  });

  it("goes on from where the picture is, and catches up with fast presses", () => {
    let t = send(rest(at(0, 0, 0)), at(1, 0, 0));
    t = advance(t, 60);
    const before = shown(t, 0.2);
    for (let x = 2; x <= 5; x++) t = send(t, at(x, 0, 0));
    expect(shown(t, 0.2)).toEqual(before);
    let ms = 0;
    for (; t.todo.length > 0; ms += 16) t = advance(t, 16);
    expect(shown(t, 0.2)).toEqual(at(5, 0, 0));
    expect(ms).toBeLessThan(400);
  });

  it("is there at once after a reset", () => {
    const t = send(send(rest(at(0, 0, 0)), at(1, 0, 0)), at(4, 4, 1));
    expect(shown(t, 0.2)).toEqual(at(4, 4, 1));
    expect(t.todo).toEqual([]);
  });
});
