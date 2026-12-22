import { useEffect, useState } from "preact/hooks";

// Plays moves back one by one on a board, for a solution that must show how
// to get there and for a hint of several steps: how many of the last moves
// the board still holds back. The moves themselves are made at once; only
// the picture lags.

/** How long the end of a looping replay rests. */
const REST_MS = 1600;

/**
 * `[left, play]`: `play(n)` holds back the last n moves, then shows one more
 * every `ms`; `play(0)` shows everything at once. With `loop` moves, the
 * replay starts over from that many after a rest at the end.
 */
export function useReplay(
  ms: number,
  loop = 0,
): [left: number, play: (n: number) => void] {
  const [left, play] = useState(0);
  useEffect(() => {
    if (left === 0 && loop === 0) return;
    const timer =
      left > 0
        ? // Only from the count it was set for: a `play` just before it wins.
          setTimeout(() => play((n) => (n === left ? left - 1 : n)), ms)
        : setTimeout(() => play(loop), REST_MS);
    return () => clearTimeout(timer);
  }, [left, ms, loop]);
  return [left, play];
}
