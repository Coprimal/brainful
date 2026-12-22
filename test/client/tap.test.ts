import { describe, expect, it } from "vitest";
import {
  APPEAR_MS,
  BAND_REST_MS,
  FADE_MS,
  FLASH_MS,
  GLIDE_MS,
  glideEase,
  HOLD_MS,
  handAt,
  loopMs,
  PRESS_MS,
  type Pt,
  REST_MS,
  runTap,
  SETTLE_MS,
  stillFrame,
  tapFrameAt,
} from "../../src/client/help/tap.ts";
import { MAX_STEP_MS } from "../../src/client/help/trace.ts";

const BLOCK = GLIDE_MS + PRESS_MS + REST_MS;

describe("glideEase", () => {
  it("goes from 0 to 1, monotone, symmetric, still at both ends", () => {
    expect(glideEase(0)).toBe(0);
    expect(glideEase(1)).toBe(1);
    expect(glideEase(0.5)).toBeCloseTo(0.5);
    let prev = 0;
    for (let i = 1; i <= 100; i++) {
      const v = glideEase(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v + glideEase(1 - i / 100)).toBeCloseTo(1);
      prev = v;
    }
    // Slow at the ends: the first and last 1% move far less than 1%.
    expect(glideEase(0.01)).toBeLessThan(0.001);
    expect(1 - glideEase(0.99)).toBeLessThan(0.001);
  });
});

describe("tapFrameAt", () => {
  const n = 4;

  it("appears, glides, presses, rests, holds solved, fades, loops", () => {
    expect(tapFrameAt(0, n)).toMatchObject({
      phase: "appear",
      opacity: 0,
      taps: 0,
    });
    const glide = tapFrameAt(APPEAR_MS + GLIDE_MS / 2, n);
    expect(glide).toMatchObject({ phase: "glide", to: 0, taps: 0 });
    expect(glide.k).toBeCloseTo(0.5);
    const press = tapFrameAt(APPEAR_MS + GLIDE_MS + PRESS_MS / 2, n);
    expect(press).toMatchObject({ phase: "press", to: 0, k: 1, taps: 1 });
    expect(press.press).toBeCloseTo(1);
    expect(tapFrameAt(APPEAR_MS + BLOCK - 1, n)).toMatchObject({
      phase: "rest",
      taps: 1,
    });
    const end = APPEAR_MS + n * BLOCK;
    expect(tapFrameAt(end + HOLD_MS / 2, n)).toMatchObject({
      ...stillFrame(n),
      ripple: -1,
    });
    expect(tapFrameAt(end + HOLD_MS + FADE_MS / 2, n)).toMatchObject({
      phase: "fade",
      opacity: 0.5,
      taps: n,
    });
    expect(loopMs(n)).toBe(end + HOLD_MS + FADE_MS);
    expect(tapFrameAt(loopMs(n), n)).toEqual(tapFrameAt(0, n));
  });

  it("lands each tap at the bottom of its press, then spreads a ring", () => {
    const land = APPEAR_MS + GLIDE_MS + PRESS_MS / 2;
    expect(tapFrameAt(land - 1, n).taps).toBe(0);
    expect(tapFrameAt(land - 1, n).ripple).toBe(-1);
    const after = tapFrameAt(land + 1, n);
    expect(after.taps).toBe(1);
    expect(after.ripple).toBeGreaterThan(0);
    expect(after.ripple).toBeLessThan(0.1);
  });

  it("never counts a tap back within a loop", () => {
    let prev = 0;
    for (let ms = 0; ms < loopMs(n) - FADE_MS; ms += 7) {
      const taps = tapFrameAt(ms, n).taps;
      expect(taps).toBeGreaterThanOrEqual(prev);
      prev = taps;
    }
    expect(prev).toBe(n);
  });
});

describe("tapFrameAt with bands", () => {
  const n = 4;
  const bands = [
    { from: 0, to: 1 },
    { from: 2, to: 3 },
  ];
  const BAND_BLOCK = BLOCK + BAND_REST_MS;
  // Tap i lands after i blocks, a pause for each band ended before it (taps
  // 1 and 3), its glide and half its press.
  const land = (i: number) =>
    APPEAR_MS +
    i * BLOCK +
    Math.floor(i / 2) * BAND_REST_MS +
    GLIDE_MS +
    PRESS_MS / 2;

  it("leaves a loop without bands as it was", () => {
    expect(loopMs(n, [])).toBe(loopMs(n));
    expect(tapFrameAt(1234, n, []).bands).toEqual([]);
    expect(stillFrame(n).bands).toEqual([]);
  });

  it("pauses as long as a band asks", () => {
    expect(loopMs(n, [{ from: 3, to: 3, rest: 2200 }])).toBe(loopMs(n) + 2200);
  });

  it("pauses after each band's last tap", () => {
    expect(loopMs(n, bands)).toBe(loopMs(n) + 2 * BAND_REST_MS);
    // The second tap's block is longer, so the third glide starts later.
    const third = APPEAR_MS + 2 * BLOCK + BAND_REST_MS;
    expect(tapFrameAt(third - 1, n, bands)).toMatchObject({
      phase: "rest",
      taps: 2,
    });
    expect(tapFrameAt(third + 1, n, bands)).toMatchObject({
      phase: "glide",
      to: 2,
      taps: 2,
    });
  });

  it("lights a band from its glide until its last tap lands, then done, then gone", () => {
    expect(tapFrameAt(APPEAR_MS - 1, n, bands).bands).toEqual([
      "before",
      "before",
    ]);
    expect(tapFrameAt(APPEAR_MS + 1, n, bands).bands).toEqual(["on", "before"]);
    const done = land(1) + SETTLE_MS;
    expect(tapFrameAt(done - 1, n, bands).bands[0]).toBe("on");
    expect(tapFrameAt(done + 1, n, bands).bands[0]).toBe("done");
    expect(tapFrameAt(done + FLASH_MS + 1, n, bands).bands).toEqual([
      "after",
      "before",
    ]);
    // Gone before the next band lights up.
    const next = APPEAR_MS + BAND_BLOCK + BLOCK;
    expect(done + FLASH_MS).toBeLessThan(next);
    expect(tapFrameAt(next + 1, n, bands).bands).toEqual(["after", "on"]);
  });

  it("holds the solved board with every band gone, and restarts them", () => {
    const end = APPEAR_MS + 2 * BAND_BLOCK + 2 * BLOCK;
    expect(tapFrameAt(end + HOLD_MS / 2, n, bands)).toMatchObject({
      phase: "hold",
      bands: ["after", "after"],
    });
    expect(tapFrameAt(loopMs(n, bands), n, bands)).toEqual(
      tapFrameAt(0, n, bands),
    );
    expect(stillFrame(n, bands).bands).toEqual(["after", "after"]);
  });

  it("spreads each ring from its own landing, past a band's pause", () => {
    const after = tapFrameAt(land(2) + 1, n, bands);
    expect(after.taps).toBe(3);
    expect(after.ripple).toBeGreaterThan(0);
    expect(after.ripple).toBeLessThan(0.1);
  });
});

describe("handAt", () => {
  const start: Pt = [100, 100];
  const targets: Pt[] = [
    [0, 0],
    [10, 20],
  ];

  it("glides from the start to the first target, then target to target", () => {
    expect(handAt(start, targets, { to: 0, k: 0 })).toEqual([100, 100]);
    expect(handAt(start, targets, { to: 0, k: 1 })).toEqual([0, 0]);
    expect(handAt(start, targets, { to: 1, k: 0.5 })).toEqual([5, 10]);
  });
});

describe("runTap", () => {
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
        queue.shift()?.(now);
      },
    };
  };

  it("draws the solved still once, with no frames, under reduced motion", () => {
    const c = fakeClock();
    const seen: unknown[] = [];
    runTap(4, { still: true, raf: c.raf, caf: c.caf }, (f) => seen.push(f));
    expect(seen).toEqual([stillFrame(4)]);
    expect(c.queue).toHaveLength(0);
  });

  it("runs on one clock, caps a hidden tab's gap, and stops", () => {
    const c = fakeClock();
    const seen: number[] = [];
    const stop = runTap(4, { still: false, raf: c.raf, caf: c.caf }, (f) =>
      seen.push(f.opacity),
    );
    c.step(1000);
    c.step(1000 + 60_000);
    expect(seen).toEqual([0, 0, MAX_STEP_MS / APPEAR_MS]);
    stop();
    expect(c.cancelled).toBe(1);
  });
});
