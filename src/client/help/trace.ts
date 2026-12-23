// The pure part of a path-tracing demo (no DOM): where the finger is along a
// polyline, the one clock that drives the hand and the stroke together, and
// the loop's phases. TraceDemo.tsx draws it.

export type Pt = readonly [number, number];

/** Ms per cell of path (cell units): the finger's constant speed. */
export const MS_PER_CELL = 320;
/** The hand fades in on the first cell before it moves. */
export const APPEAR_MS = 200;
/** Rest on the full path, before the fade out. */
export const HOLD_MS = 800;
/** Path and hand fade out together, then the loop restarts. */
export const FADE_MS = 200;
/** Longest frame step counted: a hidden tab (no frames) resumes where it was. */
export const MAX_STEP_MS = 64;
/** Half a cell of speeding up at the start and slowing down at the end. */
const RAMP_CELLS = 0.5;

export type TracePhase = "appear" | "draw" | "hold" | "fade";

export type TraceFrame = {
  /** Fraction of the path's length drawn, 0 to 1. */
  progress: number;
  /** Path and hand opacity, 0 to 1. */
  opacity: number;
  phase: TracePhase;
};

/** The full path, the hand resting on its end: the reduced-motion still. */
export const STILL_FRAME: TraceFrame = {
  progress: 1,
  opacity: 1,
  phase: "hold",
};

/** Distance from the first point to each point, along the polyline. */
export function cumulative(points: readonly Pt[]): number[] {
  const out: number[] = [];
  let d = 0;
  points.forEach((p, i) => {
    const q = points[i - 1];
    if (q) d += Math.hypot(p[0] - q[0], p[1] - q[1]);
    out.push(d);
  });
  return out;
}

/** The point at fraction `t` (clamped to 0..1) of the polyline's length. */
export function pointAt(points: readonly Pt[], t: number): [number, number] {
  const first = points[0];
  if (!first) return [0, 0];
  const cum = cumulative(points);
  const total = cum[cum.length - 1] ?? 0;
  if (total === 0) return [first[0], first[1]];
  const d = Math.min(Math.max(t, 0), 1) * total;
  let i = 1;
  while (i < points.length - 1 && (cum[i] ?? 0) < d) i++;
  const a = points[i - 1] as Pt;
  const b = points[i] as Pt;
  const from = cum[i - 1] ?? 0;
  const span = (cum[i] ?? 0) - from;
  const k = span === 0 ? 0 : (d - from) / span;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/** How many points the stroke has reached at fraction `t` of the length. */
export function reached(points: readonly Pt[], t: number): number {
  const cum = cumulative(points);
  const d = Math.min(Math.max(t, 0), 1) * (cum[cum.length - 1] ?? 0);
  return cum.filter((c) => c <= d + 1e-9).length;
}

/**
 * Distance covered at time `u` (0 to 1) for a constant speed with a short
 * speed-up at the start and slow-down at the end (`ramp`, a fraction of the
 * time): monotone, smooth speed, 0 at 0 and 1 at 1.
 */
export function strokeEase(u: number, ramp: number): number {
  const t = Math.min(Math.max(u, 0), 1);
  const a = Math.min(Math.max(ramp, 0), 0.5);
  if (a === 0) return t;
  const v = 1 / (1 - a); // top speed, so the whole area is 1
  if (t < a) return (v * t * t) / (2 * a);
  if (t > 1 - a) return 1 - (v * (1 - t) * (1 - t)) / (2 * a);
  return v * (t - a / 2);
}

/** Ms of the drawing phase for a path `length` cells long. */
export const drawMs = (length: number): number =>
  Math.max(1, length * MS_PER_CELL);

/** The frame at `ms` into the loop, for a path `length` cells long. */
export function frameAt(ms: number, length: number): TraceFrame {
  const draw = drawMs(length);
  const total = APPEAR_MS + draw + HOLD_MS + FADE_MS;
  const m = ((ms % total) + total) % total;
  if (m < APPEAR_MS) {
    return { progress: 0, opacity: m / APPEAR_MS, phase: "appear" };
  }
  if (m < APPEAR_MS + draw) {
    const ramp = length > 0 ? Math.min(0.5, RAMP_CELLS / length) : 0;
    return {
      progress: strokeEase((m - APPEAR_MS) / draw, ramp),
      opacity: 1,
      phase: "draw",
    };
  }
  if (m < APPEAR_MS + draw + HOLD_MS) {
    return { progress: 1, opacity: 1, phase: "hold" };
  }
  const f = (m - APPEAR_MS - draw - HOLD_MS) / FADE_MS;
  return { progress: 1, opacity: 1 - f, phase: "fade" };
}

export type TraceClock = {
  /** Reduced motion: one still frame, no frames requested. */
  still: boolean;
  raf: (cb: (now: number) => void) => number;
  caf: (id: number) => void;
};

/**
 * Loops the trace on one clock: `onFrame` now, then once per animation frame.
 * The time counted per frame is capped (MAX_STEP_MS), so a hidden tab, which
 * gets no frames, pauses and resumes in place. The loop takes `slow` times as
 * long. Returns the stop.
 */
export function runTrace(
  length: number,
  clock: TraceClock,
  onFrame: (frame: TraceFrame) => void,
  slow = 1,
): () => void {
  return runFrames(
    (ms) => frameAt(ms / slow, length),
    STILL_FRAME,
    clock,
    onFrame,
  );
}

/**
 * Any demo's loop on one clock: `onFrame(at(ms))` now, then once per
 * animation frame, or `still` once under reduced motion. Each frame counts
 * at most MAX_STEP_MS, so a hidden tab pauses in place. Returns the stop.
 */
export function runFrames<F>(
  at: (ms: number) => F,
  still: F,
  clock: TraceClock,
  onFrame: (frame: F) => void,
): () => void {
  if (clock.still) {
    onFrame(still);
    return () => {};
  }
  let ms = 0;
  let last: number | undefined;
  let id = 0;
  const tick = (now: number) => {
    if (last !== undefined)
      ms += Math.min(Math.max(now - last, 0), MAX_STEP_MS);
    last = now;
    onFrame(at(ms));
    id = clock.raf(tick);
  };
  onFrame(at(0));
  id = clock.raf(tick);
  return () => clock.caf(id);
}
