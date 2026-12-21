import { describe, expect, it } from "vitest";
import {
  APPEAR_MS,
  drawMs,
  FADE_MS,
  frameAt,
  HOLD_MS,
  MAX_STEP_MS,
  type Pt,
  pointAt,
  reached,
  runTrace,
  STILL_FRAME,
  strokeEase,
} from "../../src/client/help/trace.ts";
import { PATH } from "../../src/client/types/trail/guide-data.ts";

const centres: Pt[] = PATH.map(([x, y]) => [x + 0.5, y + 0.5]);
const L: Pt[] = [
  [0, 0],
  [2, 0],
  [2, 2],
];

describe("pointAt", () => {
  it("starts on the first cell centre and ends on the last", () => {
    expect(pointAt(centres, 0)).toEqual(centres[0]);
    expect(pointAt(centres, 1)).toEqual(centres[centres.length - 1]);
    expect(pointAt(centres, -1)).toEqual(centres[0]);
    expect(pointAt(centres, 2)).toEqual(centres[centres.length - 1]);
  });

  it("goes by length: midpoints land on the segments", () => {
    expect(pointAt(L, 0.25)).toEqual([1, 0]);
    expect(pointAt(L, 0.5)).toEqual([2, 0]);
    expect(pointAt(L, 0.75)).toEqual([2, 1]);
    // Each cell of the trail walk is one equal step of the length.
    const steps = centres.length - 1;
    centres.forEach((c, i) => {
      const [x, y] = pointAt(centres, i / steps);
      expect(x).toBeCloseTo(c[0]);
      expect(y).toBeCloseTo(c[1]);
    });
  });

  it("moves forward along the walk, never back", () => {
    let walked = 0;
    let prev = pointAt(centres, 0);
    for (let i = 1; i <= 200; i++) {
      const p = pointAt(centres, i / 200);
      const step = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      walked += step;
      // Never farther than the length the clock moved on.
      expect(step).toBeLessThanOrEqual(8 / 200 + 1e-9);
      prev = p;
    }
    expect(walked).toBeCloseTo(8);
  });

  it("survives an empty or one-point path", () => {
    expect(pointAt([], 0.5)).toEqual([0, 0]);
    expect(pointAt([[1, 2]], 0.5)).toEqual([1, 2]);
  });
});

describe("reached", () => {
  it("counts the cells the stroke has reached", () => {
    expect(reached(centres, 0)).toBe(1);
    expect(reached(centres, 0.5)).toBe(5);
    expect(reached(centres, 1)).toBe(centres.length);
  });
});

describe("strokeEase", () => {
  it("is monotone from 0 to 1 and steady in the middle", () => {
    expect(strokeEase(0, 0.1)).toBe(0);
    expect(strokeEase(1, 0.1)).toBeCloseTo(1);
    let prev = 0;
    for (let i = 1; i <= 100; i++) {
      const v = strokeEase(i / 100, 0.1);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    const mid = strokeEase(0.5, 0.1) - strokeEase(0.4, 0.1);
    expect(strokeEase(0.7, 0.1) - strokeEase(0.6, 0.1)).toBeCloseTo(mid);
    expect(strokeEase(0.5, 0)).toBe(0.5);
  });
});

describe("frameAt", () => {
  const draw = drawMs(8);

  it("appears, draws, holds on the full path, fades, then loops", () => {
    expect(frameAt(0, 8)).toEqual({ progress: 0, opacity: 0, phase: "appear" });
    const mid = frameAt(APPEAR_MS + draw / 2, 8);
    expect(mid.phase).toBe("draw");
    expect(mid.opacity).toBe(1);
    expect(mid.progress).toBeCloseTo(0.5);
    expect(frameAt(APPEAR_MS + draw + 1, 8)).toEqual(STILL_FRAME);
    const fade = frameAt(APPEAR_MS + draw + HOLD_MS + FADE_MS / 2, 8);
    expect(fade).toEqual({ progress: 1, opacity: 0.5, phase: "fade" });
    const total = APPEAR_MS + draw + HOLD_MS + FADE_MS;
    expect(frameAt(total, 8)).toEqual(frameAt(0, 8));
  });

  it("draws at a steady ~280-350ms per cell", () => {
    expect(draw / 8).toBeGreaterThanOrEqual(280);
    expect(draw / 8).toBeLessThanOrEqual(350);
  });
});

describe("runTrace", () => {
  const fakeClock = () => {
    const queue: ((now: number) => void)[] = [];
    let cancelled = 0;
    return {
      queue,
      get cancelled() {
        return cancelled;
      },
      raf: (cb: (now: number) => void) => queue.push(cb),
      caf: () => {
        cancelled++;
      },
      step(now: number) {
        const cb = queue.shift();
        cb?.(now);
      },
    };
  };

  it("draws the still frame once, with no frames, under reduced motion", () => {
    const c = fakeClock();
    const seen: unknown[] = [];
    runTrace(8, { still: true, raf: c.raf, caf: c.caf }, (f) => seen.push(f));
    expect(seen).toEqual([STILL_FRAME]);
    expect(c.queue).toHaveLength(0);
  });

  it("runs on one clock, caps long gaps, and stops", () => {
    const c = fakeClock();
    const seen: number[] = [];
    const stop = runTrace(8, { still: false, raf: c.raf, caf: c.caf }, (f) =>
      seen.push(f.opacity),
    );
    c.step(1000); // first frame: no time yet
    c.step(1000 + APPEAR_MS / 4);
    c.step(1000 + APPEAR_MS / 4 + 60_000); // a hidden tab: only MAX_STEP_MS counts
    expect(seen).toEqual([
      0,
      0,
      0.25,
      (APPEAR_MS / 4 + MAX_STEP_MS) / APPEAR_MS,
    ]);
    stop();
    expect(c.cancelled).toBe(1);
  });
});
