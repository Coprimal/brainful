import { describe, expect, it } from "vitest";
import {
  advance,
  between,
  moveMs,
  type Places,
  type Shown,
  type Spot,
  send,
  shown,
  type Track,
  turnsHome,
  turnsOf,
} from "../../src/client/board/isoTurn.ts";

const at = (x: number, y: number, z: number): Spot => ({ x, y, z });
const rest = (places: Places): Track => ({ at: places, todo: [], ms: 0 });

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
    let t = send(rest({ a: at(0, 0, 0) }), { a: at(1, 0, 0) });
    t = advance(t, 60);
    const before = shown(t, "a", 0.2);
    for (let x = 2; x <= 5; x++) t = send(t, { a: at(x, 0, 0) });
    expect(shown(t, "a", 0.2)).toEqual(before);
    let ms = 0;
    for (; t.todo.length > 0; ms += 16) t = advance(t, 16);
    expect(shown(t, "a", 0.2)).toEqual(at(5, 0, 0));
    expect(ms).toBeLessThan(400);
  });

  it("is there at once after a reset", () => {
    const t = send(send(rest({ a: at(0, 0, 0) }), { a: at(1, 0, 0) }), {
      a: at(4, 4, 1),
    });
    expect(shown(t, "a", 0.2)).toEqual(at(4, 4, 1));
    expect(t.todo).toEqual([]);
  });

  it("keeps a pushed crate ahead of its walker, however fast the presses", () => {
    // Three steps to the crate, then a push off an edge two steps high.
    const crate = at(4.05, 0.05, 2);
    let t = rest({ walker: at(0.23, 0.23, 2), crate });
    for (const x of [1, 2, 3])
      t = send(t, { walker: at(x + 0.23, 0.23, 2), crate });
    t = send(t, { walker: at(4.23, 0.23, 2), crate: at(5.05, 0.05, 0) });
    for (; t.todo.length > 0; t = advance(t, 8)) {
      const [w, c] = [shown(t, "walker", 0.23), shown(t, "crate", 0.05)];
      expect(c?.x).toBeGreaterThanOrEqual((w?.x ?? 9) + 0.54);
      if ((w?.x ?? 0) < 3.23 - 1e-9) expect(c).toEqual(crate);
    }
    expect(shown(t, "crate", 0.05)).toEqual(at(5.05, 0.05, 0));
  });
});

describe("a piece that another one lifts", () => {
  const water = (z: number) => at(0, 0, z);
  const all = (t: Track) => {
    const seen: { top: number; swimmer: number; box: number }[] = [];
    for (; t.todo.length > 0; t = advance(t, 8))
      seen.push({
        top: shown(t, "water", 0)?.z ?? 9,
        swimmer: shown(t, "swimmer", 0.23)?.z ?? 9,
        box: shown(t, "box", 0.05)?.z ?? 9,
      });
    return seen;
  };

  it("lies on it all the way, and waits where it does not reach it", () => {
    // The swimmer stands at 1, one step above the water, and ends on its top.
    const swimmer = at(1.23, 1.23, 1);
    const box = at(2.05, 2.05, 0);
    const from = { water: water(0), swimmer, box };
    const to = {
      water: water(2),
      swimmer: { ...swimmer, z: 2, on: "water" },
      box: { ...box, on: "water" },
    };
    const seen = all(send(rest(from), to));
    expect(seen.length).toBeGreaterThan(20);
    for (const p of seen) {
      expect(p.swimmer).toBeCloseTo(Math.max(1, p.top));
      expect(p.box).toBe(0);
    }
    const tops = seen.map((p) => p.top);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  });

  it("goes down with it and stops on its floor", () => {
    const box = at(2.05, 2.05, 0);
    const swimmer = at(1.23, 1.23, 2);
    const from = { water: water(2), swimmer, box };
    const to = {
      water: water(0),
      swimmer: { ...swimmer, z: 1, on: "water" },
      box,
    };
    for (const p of all(send(rest(from), to)))
      expect(p.swimmer).toBeCloseTo(Math.max(1, p.top));
  });

  it("stands on top of a crate that floats, up and down", () => {
    // The crate lies one step above the water, so both wait for it at first.
    const when = (level: number, z: number) => ({
      water: water(level),
      crate: { ...at(1.05, 1.05, z), on: "water" },
      rider: { ...at(1.23, 1.23, z + 1), on: "crate" },
    });
    for (const [from, to] of [
      [when(0, 1), when(2, 2)],
      [when(2, 2), when(0, 1)],
    ] as const) {
      let t = send(rest(from), to);
      const seen = new Set<number>();
      for (; t.todo.length > 0; t = advance(t, 8)) {
        const [crate, rider] = [shown(t, "crate", 0.05), shown(t, "rider", 0)];
        expect(rider?.z).toBeCloseTo((crate?.z ?? 9) + 1);
        seen.add(rider?.z ?? 9);
      }
      expect(seen.size).toBeGreaterThan(5);
    }
  });
});

describe("a lift that goes once the step is done", () => {
  // The walker steps onto the plate, and the lift takes a crate up two steps.
  const crate = at(3.05, 0.05, 0);
  const from = { walker: at(0.23, 0.23, 0), lift: at(3, 0, 0), crate };
  const to = {
    walker: at(1.23, 0.23, 0),
    lift: { ...at(3, 0, 2), late: 2 },
    crate: { ...crate, z: 2, late: 2 },
  };

  it("waits for the walker, and takes the crate along", () => {
    let t = send(rest(from), to);
    let ms = 0;
    for (; t.todo.length > 0; t = advance(t, 8), ms += 8) {
      const [w, l, c] = ["walker", "lift", "crate"].map((id) =>
        shown(t, id, 0.05),
      );
      expect(c?.z).toBeCloseTo(l?.z ?? 9);
      if (l && l.z > 0) expect(w?.x).toBe(1.23);
    }
    // Two halves are one move: nothing goes faster than it would alone.
    expect(ms).toBeGreaterThan(400);
    expect(shown(t, "lift", 0)).toMatchObject(at(3, 0, 2));
  });

  // Its slab lies a little under the floor, so its heights are no whole numbers.
  it.each([
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [2, 1],
    [1, 0],
    [2, 0],
  ])("sets off late from any height: %i to %i", (low, high) => {
    const thin = 0.16;
    const lift = { ...at(3, 0, high - thin), late: high - low };
    const t = send(rest({ ...from, lift: at(3, 0, low - thin) }), {
      ...from,
      walker: to.walker,
      lift,
    });
    expect(t.todo).toHaveLength(2);
  });

  it("is still where it was drawn again, and takes a move back at once", () => {
    let t = send(rest(from), to);
    expect(send(t, to)).toBe(t);
    while (t.todo.length > 0) t = advance(t, 16);
    expect(send(t, to)).toBe(t);
    expect(send(t, from).todo).toHaveLength(1);
  });
});

describe("a way with stops on a 3D board", () => {
  // Four cells at the height of a ledge, then down from it.
  const via = [at(-4, 0, 1), at(0, 0, 1)];
  const crate = { ...at(4.05, 0.05, 0), via };
  const from = { crate: at(0.05, 0.05, 1), rider: at(0.23, 0.23, 2) };
  const flown = { crate, rider: { ...at(4.23, 0.23, 1), via } };
  /** Every picture until all is at rest. */
  const film = (track: Track, ms = 8) => {
    const all: { crate: Spot; rider: Spot }[] = [];
    for (let t = track; t.todo.length > 0; t = advance(t, ms))
      all.push({
        crate: shown(t, "crate", 0.05) as Spot,
        rider: shown(t, "rider", 0.23) as Spot,
      });
    return all;
  };
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  it("goes over every stop, always as fast", () => {
    const all = film(send(rest(from), flown)).map((p) => p.crate);
    const corner = at(4.05, 0.05, 1);
    expect(Math.min(...all.map((p) => far(p, corner)))).toBeLessThan(0.1);
    for (const p of all) if (p.x < 4.05 - 1e-9) expect(p.z).toBe(1);
    const steps = all.slice(1).map((p, i) => far(p, all[i] as Spot));
    // The one round the corner is cut a little short.
    const slow = steps.filter((s) => s < (steps[0] as number) - 1e-6);
    expect(slow.length).toBeLessThan(2);
    expect(Math.max(...steps)).toBeCloseTo(steps[0] as number);
  });

  it("carries a rider along, there and back", () => {
    const home = [at(4, 0, -1), at(4, 0, 0)];
    const back = {
      crate: { ...from.crate, via: home },
      rider: { ...from.rider, via: home },
    };
    const all = film(send(send(rest(from), flown), back));
    expect(all.length).toBeGreaterThan(50);
    for (const p of all) {
      expect(p.rider.x - p.crate.x).toBeCloseTo(0.18);
      expect(p.rider.z - p.crate.z).toBeCloseTo(1);
    }
    expect(all.some((p) => p.crate.x > 4.04)).toBe(true);
  });

  it("is never left behind by a quick next move", () => {
    let t = advance(send(rest(from), flown), 24);
    const mid = shown(t, "crate", 0.05) as Spot;
    t = send(t, { ...flown, rider: at(3.23, 0.23, 0) });
    expect(shown(t, "crate", 0.05)).toEqual(mid);
    const all = film(t);
    // Still over the ledge's end before it drops, and not slower than alone.
    for (const p of all) if (p.crate.x < 4.05 - 1e-9) expect(p.crate.z).toBe(1);
    expect(all.length).toBeLessThan(film(send(rest(from), flown)).length);
    for (; t.todo.length > 0; t = advance(t, 8));
    expect(shown(t, "crate", 0.05)).toMatchObject(at(4.05, 0.05, 0));
    expect(shown(t, "rider", 0.23)).toEqual(at(3.23, 0.23, 0));
  });

  it("is not taken from anywhere else: an undo is there at once", () => {
    const t = send(send(rest(from), flown), from);
    expect(t.todo).toEqual([]);
    // Back at a place whose own way there set off somewhere else.
    const other = send(rest({ crate: at(2.05, 0.05, 0) }), { crate });
    expect(other.todo).toEqual([]);
  });
});

describe("a way with stops that ends on a lift", () => {
  // The walker glides two cells onto a lift, which then takes it up two steps.
  const via = [at(-2, 0, 0), at(-1, 0, -1), at(0, 0, -2)];
  const from = { walker: at(0.23, 0.23, 2), lift: at(2, 0, 0) };
  const to = {
    walker: { ...at(2.23, 0.23, 2), via, late: 2 },
    lift: { ...at(2, 0, 2), late: 2 },
  };

  it("goes over every stop first, and only then up with the lift", () => {
    let t = send(rest(from), to);
    expect(t.todo).toHaveLength(2);
    let near = 9;
    for (; t.todo.length > 0; t = advance(t, 8)) {
      const [w, l] = [shown(t, "walker", 0.23), shown(t, "lift", 0)];
      const [x, z] = [(w?.x ?? 9) - 0.23, w?.z ?? 9];
      near = Math.min(near, Math.hypot(x - 1, z - 1));
      // A step lower with each cell, then on top of the lift.
      expect(z).toBeCloseTo(x < 2 - 1e-9 ? 2 - x : (l?.z ?? 9));
      if (x < 2 - 1e-9) expect(l?.z).toBe(0);
    }
    expect(near).toBeLessThan(0.1);
    expect(shown(t, "walker", 0.23)).toMatchObject(at(2.23, 0.23, 2));
  });

  it("takes the longest way and then the lift, not the longer of the two", () => {
    /** Until the clock is at rest. */
    const clock = (a: Places, b: Places) => {
      let ms = 0;
      for (let t = send(rest(a), b); t.todo.length > 0; ms++) t = advance(t, 1);
      return ms;
    };
    // Also when one thing flies and another one is lifted.
    const apart = { ...to, walker: { ...to.walker, z: 0, late: undefined } };
    const down = [at(-2, 0, 2), at(-1, 0, 1)];
    for (const end of [
      to,
      { ...apart, walker: { ...apart.walker, via: down } },
    ])
      expect(moveMs(Object.values(end))).toBeCloseTo(clock(from, end), -1);
  });
});

describe("a part that turns", () => {
  const HALF = 0.27;
  /** After `quarters`; the rider stands on (x, y), on a cross round (1, 1). */
  const when = (quarters: number, x: number, y: number, isOn = true) => ({
    table: { x: quarters, y: 0, z: 0, isTurn: true },
    rider: {
      ...at(x + 0.5 - HALF, y + 0.5 - HALF, 1),
      turn: isOn ? { id: "table", x: 1.5 - HALF, y: 1.5 - HALF } : undefined,
    },
  });
  const rider = (t: Track) => shown(t, "rider", 0.23);

  it("takes along whoever stands on it, and an undo takes them back", () => {
    let t = send(rest(when(0, 1, 0)), when(1, 2, 1));
    expect(t.todo).toHaveLength(1);
    let last = -91;
    for (; t.todo.length > 0; t = advance(t, 16)) {
      const { ride, ...spot } = rider(t) as Shown;
      const by = ride?.by ?? 0;
      // Where it ends, turned back by what the table has still to go.
      expect(spot).toEqual(at(2.23, 1.23, 1));
      expect(by).toBeGreaterThan(last);
      expect(by).toBeCloseTo(90 * ((shown(t, "table", 0)?.x ?? 0) - 1));
      last = by;
    }
    expect(rider(t)?.ride).toBeUndefined();
    t = advance(send(t, when(0, 1, 0)), 16);
    expect(rider(t)?.ride?.by).toBeGreaterThan(80);
  });

  it("turns whoever stands on its middle, and nobody beside it", () => {
    const by = (x: number, y: number, isOn?: boolean) =>
      rider(advance(send(rest(when(0, x, y, isOn)), when(1, x, y, isOn)), 100));
    expect(by(1, 1)?.ride?.by).toBeLessThan(0);
    expect(by(3, 1, false)).toEqual(at(3.23, 1.23, 1));
  });

  it("adds up taps, and a step waits for the turn", () => {
    // Round once, one tap after the other, then off to the back.
    const cells = [
      [1, 0],
      [2, 1],
      [1, 2],
      [0, 1],
      [1, 0],
    ] as const;
    let t = rest(when(0, 1, 0));
    cells.forEach(([x, y], n) => {
      if (n > 0) t = send(t, when(n, x, y));
    });
    t = send(t, when(4, 1, -1, false));
    expect(t.todo).toHaveLength(5);
    let last = 0;
    for (; t.todo.length > 0; t = advance(t, 8)) {
      const now = shown(t, "table", 0)?.x ?? 0;
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
      if (now === 4) continue;
      // Sent on already to where nothing turns, but still on its way round.
      expect(rider(t)?.y).toBeGreaterThanOrEqual(0);
      if (now % 1 > 0)
        expect(rider(t)?.ride).toMatchObject({ id: "table", x: 1.5 - HALF });
    }
    expect(last).toBe(4);
    expect(rider(t)?.y).toBeCloseTo(-0.77);
  });
});

describe("a drag that turns a 3D board", () => {
  it("goes on to the next quarter past 30 degrees, else back", () => {
    const by = (d: number) => turnsOf(d, d);
    expect([10, 29, 31, 90, 119, 121].map(by)).toEqual([0, 0, 1, 1, 1, 2]);
    expect([-10, -29, -31, -90, -119, -121].map(by)).toEqual([
      0, 0, -1, -1, -1, -2,
    ]);
  });

  it("goes on by thirds where a board says so", () => {
    const by = (d: number) => turnsOf(d, d, 120);
    expect([29, 31, 120, 149, 151].map(by)).toEqual([0, 1, 1, 1, 2]);
    expect([-29, -31, -149, -151].map(by)).toEqual([0, -1, -1, -2]);
  });
});

describe("a reset", () => {
  it("turns the board back the short way", () => {
    expect(
      [-450, -90, 0, 90, 180, 270, 360, 630].map((a) => turnsHome(30 + a)),
    ).toEqual([1, 1, 0, -1, -2, 1, 0, 1]);
  });

  it("does so by thirds too", () => {
    expect(
      [-240, -120, 0, 120, 240, 360].map((a) => turnsHome(30 + a, 120)),
    ).toEqual([-1, 1, 0, -1, 1, 0]);
  });
});
