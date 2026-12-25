import { describe, expect, it } from "vitest";
import {
  type Box,
  CAMERA,
  cellBox,
  type Dir,
  facesOf,
  HOME_ANGLE,
  orderBoxes,
  type Point,
  pickBox,
  project,
  STEP,
  screenDir,
  seenShare,
  TILTS_ALL_ROUND,
  type Turn,
  type Turns,
  turnedView,
  UNIT,
  type View,
} from "../../src/core/iso.ts";

const N = 6;
const VIEWS = [0, 1, 2, 3].map((turn) => HOME_ANGLE + 90 * turn);
const view = (angle: number, w = N, h = w, top = 4): View => ({
  w,
  h,
  top,
  angle,
});
const rad = (d: number) => (d * Math.PI) / 180;

function random(seed: number) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

const heights = (r: () => number): number[] =>
  Array.from({ length: N * N }, () => {
    const v = r();
    return v < 0.55 ? 0 : v < 0.7 ? 1 : v < 0.9 ? 2 : 3;
  });
const blocks = (ground: number[], w = N): Box[] =>
  ground.map((z, i) => cellBox(i % w, Math.floor(i / w), -0.3, z));

/**
 * What a ray from the viewer meets first, worked out without any drawing
 * order: the box whose near side lies closest, and by how much.
 */
function nearest(v: View, boxes: Box[], p: Point, turns: Turns = []) {
  const near = boxes.map((b, i) => throughBox(turnedView(v, turns[i]), b, p));
  const [best, second] = [...near].sort((x, y) => y.out - x.out);
  // On an edge either of the two boxes is right.
  if (!best || !second || best.out < -90 || best.isGrazed) return null;
  return best.out - second.out > 0.02 ? near.indexOf(best) : null;
}

/** How near to the viewer the ray leaves the box. */
function throughBox(v: View, b: Box, p: Point) {
  const [s, c] = [Math.sin(rad(v.angle)), Math.cos(rad(v.angle))];
  const [ce, se] = [
    Math.cos(rad(v.tilt ?? CAMERA)),
    Math.sin(rad(v.tilt ?? CAMERA)),
  ];
  // The point on the floor drawn at p, and the way from there to the viewer.
  const [a, d] = [
    (p.x - (v.off?.x ?? 0)) / UNIT,
    (p.y - (v.off?.y ?? 0)) / UNIT / se,
  ];
  const from = [a * c + d * s + v.w / 2, -a * s + d * c + v.h / 2, 0];
  const way = [s * ce, c * ce, se / STEP];
  let into = Number.NEGATIVE_INFINITY;
  let out = Number.POSITIVE_INFINITY;
  [
    [b.x0, b.x1],
    [b.y0, b.y1],
    [b.z0, b.z1],
  ].forEach(([lo = 0, hi = 0], i) => {
    const [t0, t1] = [
      (lo - (from[i] as number)) / (way[i] as number),
      (hi - (from[i] as number)) / (way[i] as number),
    ];
    into = Math.max(into, Math.min(t0, t1));
    out = Math.min(out, Math.max(t0, t1));
  });
  return { out: out - into > -0.02 ? out : -99, isGrazed: out - into < 0.02 };
}

/** Wrong picks over a grid of points; also how many points were compared. */
function wrongPicks(v: View, boxes: Box[], gap: number, turns?: Turns) {
  let wrong = 0;
  let all = 0;
  for (let x = -210; x <= 210; x += gap) {
    for (let y = -260; y <= 160; y += gap) {
      const box = nearest(v, boxes, { x, y }, turns);
      if (box === null) continue;
      all++;
      if (pickBox(v, boxes, { x, y }, turns)?.box !== box) wrong++;
    }
  }
  return { wrong, all };
}

describe("iso", () => {
  it("hits the block in front, in every view, from every height and during a turn", () => {
    const r = random(7);
    let all = 0;
    for (const tilt of [...TILTS_ALL_ROUND, 57, -10]) {
      const boxes = blocks(heights(r));
      for (const home of VIEWS)
        for (const turned of [0, 15, 45, 60, 75]) {
          const v = { ...view(home + turned), tilt };
          const got = wrongPicks(v, boxes, 31);
          expect(got.wrong, `${home}+${turned}, ${tilt}`).toBe(0);
          all += got.all;
        }
    }
    expect(all).toBeGreaterThan(3000);
  });

  it("keeps the order while a walker pushes a crate, which then falls", () => {
    const r = random(11);
    let frames = 0;
    for (let n = 0; n < 24; n++) {
      const ground = heights(r);
      // In a row, one of the four ways: the walker, the crate, where it goes.
      const [dx, dy] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ][n % 4] as [number, number];
      const x = 2 + Math.floor(r() * 2);
      const y = 2 + Math.floor(r() * 2);
      const [a, c] = [2, Math.floor(r() * 3)];
      ground[y * N + x] = a;
      ground[(y + dy) * N + x + dx] = a;
      ground[(y + 2 * dy) * N + x + 2 * dx] = c;
      const boxes = blocks(ground);
      for (const angle of VIEWS)
        for (let i = 0; i <= 8; i++) {
          const f = i / 8;
          const drop = f < 0.5 ? a : a + (c - a) * (2 * f - 1);
          const pushed = 1 + Math.min(1, 2 * f);
          const crate = cellBox(
            x + dx * pushed,
            y + dy * pushed,
            drop,
            drop + 1,
            0.05,
          );
          const walker = cellBox(x + dx * f, y + dy * f, a, a + 1, 0.2);
          const all = [...boxes, crate, walker];
          const v = view(angle + (n % 3 ? i * 9 : 0));
          const order = orderBoxes(v, all);
          expect([...order].sort((p, q) => p - q)).toEqual(
            all.map((_, k) => k),
          );
          expect(wrongPicks(v, all, 67).wrong).toBe(0);
          frames++;
        }
    }
    expect(frames).toBe(24 * 4 * 9);
  });

  it("walks the way a key or a swipe points on screen", () => {
    const keys: [number, number][] = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    for (const angle of VIEWS) {
      const v = view(angle);
      const dirs = keys.map(([x, y]) => screenDir(v, x, y));
      expect(new Set(dirs).size).toBe(4);
      dirs.forEach((dir, i) => {
        const step = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }[
          dir as Dir
        ] as [number, number];
        const from = project(v, 0, 0, 0);
        const to = project(v, step[0], step[1], 0);
        const [kx, ky] = keys[i] as [number, number];
        // Within 45 degrees of the key.
        const along = (to.x - from.x) * kx + (to.y - from.y) * ky;
        expect(
          along / Math.hypot(to.x - from.x, to.y - from.y),
        ).toBeGreaterThan(Math.SQRT1_2);
      });
    }
    expect(screenDir(view(HOME_ANGLE), 0, -1)).toBe("U");
    expect(screenDir(view(HOME_ANGLE), 3, 4, 6)).toBeNull();
  });

  it("measures how much of a top is seen", () => {
    const share = (
      ground: string[],
      x: number,
      y: number,
      extra: Box[] = [],
    ) => {
      const w = ground[0]?.length ?? 0;
      const boxes = blocks([...ground.join("")].map(Number), w);
      const v = view(HOME_ANGLE, w, ground.length);
      return seenShare(v, [...boxes, ...extra], y * w + x, "top");
    };
    const flat = ["000", "000", "000"];
    expect(share(flat, 1, 1)).toBe(1);
    // Behind a block one step high, and behind a crate, drawn a little smaller.
    expect(share(["000", "000", "010"], 1, 1)).toBe(0.48);
    expect(share(flat, 1, 1, [cellBox(1, 2, 0, 1, 0.05)])).toBe(0.56);
    // Left of a wall one and two steps high; a pit in the middle.
    expect(share(["001", "001", "001"], 1, 1)).toBe(0.6);
    expect(share(["002", "002", "002"], 1, 1)).toBe(0.24);
    expect(share(["111", "101", "111"], 1, 1)).toBe(0.24);
  });

  it("keeps the order while a cross on the board turns", () => {
    const r = random(23);
    const GAP = 0.08;
    let all = 0;
    for (let n = 0; n < 12; n++) {
      const [kx, ky] = [1 + Math.floor(r() * 4), 1 + Math.floor(r() * 4)];
      const out = blocks(heights(r)).filter(
        (b) => Math.abs(b.x0 - kx) > 1 || Math.abs(b.y0 - ky) > 1,
      );
      const part = (dx: number, dy: number, z0: number, z1: number, by = GAP) =>
        cellBox(kx + dx, ky + dy, z0, z1, by);
      const arms = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ].flatMap(([dx = 0, dy = 0]) => {
        const z = Math.floor(r() * 5) - 1;
        return z < 0 ? [] : [part(dx, dy, -0.3, z)];
      });
      const mid = Math.floor(r() * 3);
      const own = [
        part(0, 0, -0.3, mid),
        ...arms,
        // A rider on the middle.
        part(0, 0, mid, mid + 0.9, 0.23),
      ];
      const boxes = [...out, ...own];
      const pivot = { id: "a", x: kx + 0.5, y: ky + 0.5 };
      for (const home of VIEWS)
        for (const by of [-90, -80, -45, -10]) {
          const turns = boxes.map((_, i): Turn | undefined =>
            i < out.length ? undefined : { ...pivot, by },
          );
          const v = view(home + (n % 3) * 20);
          const got = wrongPicks(v, boxes, 37, turns);
          expect(got.wrong, `${n}: ${home}, ${by}`).toBe(0);
          all += got.all;
        }
    }
    expect(all).toBeGreaterThan(5000);
  });

  it("orders parts of one cross that are whole quarters apart", () => {
    // The rider ends on the right arm; that arm has two more turns to go.
    const pivot = { id: "a", x: 1.5, y: 1.5 };
    const back = cellBox(1, 0, -0.3, 1, 0.08);
    const rider = cellBox(2, 1, 1, 1.9, 0.23);
    for (const by of [-90, -45, 0]) {
      const turns = [
        { ...pivot, by },
        { ...pivot, by: by + 90 },
      ];
      const v = view(HOME_ANGLE, 3);
      expect(orderBoxes(v, [rider, back], turns), `${by}`).toEqual([1, 0]);
      const middle = [rider, back].map((b, i) =>
        project(
          turnedView(v, turns[i]),
          (b.x0 + b.x1) / 2,
          (b.y0 + b.y1) / 2,
          1,
        ),
      );
      expect(middle[0]?.x).toBeCloseTo(middle[1]?.x ?? 0);
      expect(middle[0]?.y).toBeCloseTo(middle[1]?.y ?? 0);
    }
  });

  it("shades a side evenly through a turn", () => {
    const shades = (angle: number) =>
      Object.fromEntries(
        facesOf(view(angle), cellBox(0, 0, 0, 1)).map((f) => [f.side, f.shade]),
      );
    for (let a = 0; a < 360; a++) {
      const [now, next] = [shades(a), shades(a + 1)];
      for (const side of ["x", "y"] as const)
        if (now[side] !== undefined && next[side] !== undefined)
          expect(Math.abs(now[side] - next[side])).toBeLessThan(0.02);
    }
  });
});
