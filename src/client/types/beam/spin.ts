import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Setting } from "../../../core/types/beam-sim.ts";
import { prefersStill } from "../../help/script.ts";
import { degreesTo } from "./logic.ts";

// Pillars turn to their new place frame by frame: they are projected anew each
// frame, so no CSS transition can do it.

/** Keep equal to --dur-base in motion.css. */
const SPIN_MS = 220;
/** What a press shows at once, before the first frame. */
const FRAME_MS = 16;

/** `from`: how far it had to turn, in degrees; `ms`: since then. */
type Spin = { from: number; ms: number };

const leftOf = ({ from, ms }: Spin) => {
  const left = 1 - Math.min(1, ms / SPIN_MS);
  return from * left ** 3;
};

/** How far each pillar still has to turn to stand as in `setting`. */
export function useSpins(setting: Setting): number[] {
  const [, draw] = useState(0);
  const ref = useRef<{ at: Setting; spins: Spin[] }>(undefined);
  ref.current ??= { at: setting, spins: [] };
  const state = ref.current;
  if (state.at !== setting) {
    const before = state.at;
    state.spins = setting.map((q, i) => {
      const spin = state.spins[i] ?? { from: 0, ms: SPIN_MS };
      const by = degreesTo(before[i] ?? q, q);
      if (by === 0) return spin;
      return {
        from: prefersStill() ? 0 : leftOf(spin) + by,
        ms: FRAME_MS,
      };
    });
    state.at = setting;
  }
  const busy = state.spins.some((s) => leftOf(s) !== 0);

  useLayoutEffect(() => {
    if (!busy) return;
    let before = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      // After a hidden tab it goes on, it does not catch up.
      const ms = Math.min(64, Math.max(0, now - before));
      before = now;
      for (const s of state.spins) s.ms += ms;
      draw((n) => n + 1);
      if (state.spins.some((s) => leftOf(s) !== 0))
        id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [busy, state]);

  return setting.map((_, i) => {
    const spin = state.spins[i];
    return spin ? leftOf(spin) : 0;
  });
}
