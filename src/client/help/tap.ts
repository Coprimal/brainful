import { runFrames, type TraceClock } from "./trace.ts";

// The pure part of a tap demo (no DOM): the hand glides from target to target
// on a smooth ease, presses, and each tap lands at the bottom of its press;
// then the solved board rests with the check, fades, and the loop restarts.
// Optional bands light a part of the scene over a run of taps, then flash
// "done" and go, before the next glide. One clock drives it all (runFrames).
// TapDemo.tsx draws it.

export type Pt = readonly [number, number];

/** The hand fades in on its start point. */
export const APPEAR_MS = 240;
/** One glide from a point to the next target. */
export const GLIDE_MS = 560;
/** One tap: down and up again; it lands half way. */
export const PRESS_MS = 240;
/** A short rest on the target after a tap, before the next glide. */
export const REST_MS = 160;
/** The ring that spreads from a tap, from the moment it lands. */
export const RIPPLE_MS = 420;
/** Rest on the solved board with the check, before the fade out. */
export const HOLD_MS = 1100;
/** Board, hand and check fade out together, then the loop restarts. */
export const FADE_MS = 240;

/** A band turns "done" this long after its last tap lands (the digit settles). */
export const SETTLE_MS = 160;
/** How long a band shows "done" before it goes. */
export const FLASH_MS = 560;
/** Room for a band's fade out (CSS, --dur-base) before the next glide. */
const BAND_OUT_MS = 240;

const BLOCK_MS = GLIDE_MS + PRESS_MS + REST_MS;
/** When a tap lands, from the start of its block. */
const LAND_MS = GLIDE_MS + PRESS_MS / 2;
/** The extra rest after a band's last tap: settle, flash, fade out. */
export const BAND_REST_MS =
  SETTLE_MS + FLASH_MS + BAND_OUT_MS - (BLOCK_MS - LAND_MS);

/** A band: on from the glide to tap `from` until tap `to` lands, then done.
 * `rest`: ms after tap `to`, for a scene that plays longer (BAND_REST_MS). */
export type Band = {
  readonly from: number;
  readonly to: number;
  readonly rest?: number;
};

/** before: not yet on; on: lit; done: the run of taps is complete; after: gone. */
export type BandState = "before" | "on" | "done" | "after";

export type TapPhase = "appear" | "glide" | "press" | "rest" | "hold" | "fade";

export type TapFrame = {
  /** The target the hand is on or gliding to; it comes from the one before (-1: start). */
  to: number;
  /** Glide progress toward `to`, eased, 0 to 1. */
  k: number;
  /** How many taps have landed. */
  taps: number;
  /** Press depth, 0 (up) to 1 (down). */
  press: number;
  /** The last tap's spreading ring, 0 to 1, or -1 when there is none. */
  ripple: number;
  /** Hand (and, in the fade, board state) opacity, 0 to 1. */
  opacity: number;
  phase: TapPhase;
  /** Each band's state, in the order of the bands. */
  bands: BandState[];
};

/** Every tap landed, the hand resting on the last target, every band gone:
 * the reduced-motion still. */
export function stillFrame(n: number, bands: readonly Band[] = []): TapFrame {
  return {
    to: Math.max(0, n - 1),
    k: 1,
    taps: n,
    press: 0,
    ripple: -1,
    opacity: 1,
    phase: "hold",
    bands: bands.map(() => "after"),
  };
}

/** Cubic ease-in-out: still at both ends, so a glide never jerks. */
export function glideEase(t: number): number {
  const u = Math.min(Math.max(t, 0), 1);
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
}

/** When each tap's block starts (after the appear), then the end of the last. */
function blockStarts(n: number, bands: readonly Band[]): number[] {
  const out = [0];
  for (let i = 0; i < n; i++) {
    const band = bands.find((b) => b.to === i);
    const rest = band ? (band.rest ?? BAND_REST_MS) : 0;
    out.push((out[i] ?? 0) + BLOCK_MS + rest);
  }
  return out;
}

/** A band's state `t` ms after the appear. */
function bandAt(t: number, b: Band, starts: readonly number[]): BandState {
  const on = starts[b.from] ?? 0;
  const done = (starts[b.to] ?? 0) + LAND_MS + SETTLE_MS;
  if (t < on) return "before";
  if (t < done) return "on";
  return t < done + FLASH_MS ? "done" : "after";
}

/** The loop's length for `n` taps (and their bands). */
export const loopMs = (n: number, bands: readonly Band[] = []): number =>
  APPEAR_MS + (blockStarts(n, bands)[n] ?? 0) + HOLD_MS + FADE_MS;

/** The frame at `ms` into the loop, for `n` taps (and their bands). */
export function tapFrameAt(
  ms: number,
  n: number,
  bands: readonly Band[] = [],
): TapFrame {
  const starts = blockStarts(n, bands);
  const total = APPEAR_MS + (starts[n] ?? 0) + HOLD_MS + FADE_MS;
  const m = ((ms % total) + total) % total;
  const base = { press: 0, ripple: -1, opacity: 1 };
  if (m < APPEAR_MS)
    return {
      ...base,
      to: 0,
      k: 0,
      taps: 0,
      opacity: m / APPEAR_MS,
      phase: "appear",
      bands: bands.map(() => "before"),
    };
  const t = m - APPEAR_MS;
  let i = 0;
  while (i < n && t >= (starts[i + 1] ?? 0)) i++;
  const u = t - (starts[i] ?? 0);
  const states = bands.map((b) => bandAt(t, b, starts));
  let frame: TapFrame;
  if (i >= n) {
    const fade = u - HOLD_MS;
    frame = {
      ...stillFrame(n, bands),
      opacity: fade > 0 ? 1 - fade / FADE_MS : 1,
      phase: fade > 0 ? "fade" : "hold",
    };
  } else if (u < GLIDE_MS) {
    frame = {
      ...base,
      to: i,
      k: glideEase(u / GLIDE_MS),
      taps: i,
      phase: "glide",
      bands: states,
    };
  } else if (u < GLIDE_MS + PRESS_MS) {
    const p = (u - GLIDE_MS) / PRESS_MS;
    frame = {
      ...base,
      to: i,
      k: 1,
      taps: p >= 0.5 ? i + 1 : i,
      press: Math.sin(Math.PI * p),
      phase: "press",
      bands: states,
    };
  } else {
    frame = {
      ...base,
      to: i,
      k: 1,
      taps: i + 1,
      phase: "rest",
      bands: states,
    };
  }
  if (frame.taps > 0) {
    const since = t - ((starts[frame.taps - 1] ?? 0) + LAND_MS);
    if (since >= 0 && since < RIPPLE_MS) frame.ripple = since / RIPPLE_MS;
  }
  return frame;
}

/** Where the hand is: from the target before `to` (or `start`) toward `to`. */
export function handAt(
  start: Pt,
  targets: readonly Pt[],
  f: Pick<TapFrame, "to" | "k">,
): [number, number] {
  const from = f.to > 0 ? (targets[f.to - 1] ?? start) : start;
  const to = targets[f.to] ?? from;
  return [from[0] + (to[0] - from[0]) * f.k, from[1] + (to[1] - from[1]) * f.k];
}

/** Loops a tap demo of `n` taps (and their bands) on one clock (see
 * runFrames). Returns the stop. */
export function runTap(
  n: number,
  clock: TraceClock,
  onFrame: (frame: TapFrame) => void,
  bands: readonly Band[] = [],
): () => void {
  return runFrames(
    (ms) => tapFrameAt(ms, n, bands),
    stillFrame(n, bands),
    clock,
    onFrame,
  );
}
