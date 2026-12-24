import { useEffect, useRef, useState } from "preact/hooks";
import { useT } from "../i18n";
import "./strings";

/** m:ss */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Elapsed whole seconds. Built on performance.now() so it never drifts; the
 * state changes (and so the tree re-renders) at most once per second. The
 * clock stops while `paused` (or at `limit`); a new `resetKey` restarts it from zero.
 */
export function useClock(
  paused: boolean,
  resetKey: number,
  limit?: number,
): number {
  const base = useRef(0); // ms counted before the current run
  const lastReset = useRef(resetKey);
  const [seconds, setSeconds] = useState(0);
  const halted = paused || (limit !== undefined && seconds >= limit);
  useEffect(() => {
    if (lastReset.current !== resetKey) {
      lastReset.current = resetKey;
      base.current = 0;
    }
    if (halted) {
      setSeconds(Math.floor(base.current / 1000));
      return;
    }
    const start = performance.now();
    const read = () => base.current + (performance.now() - start);
    setSeconds(Math.floor(read() / 1000));
    const id = setInterval(() => setSeconds(Math.floor(read() / 1000)), 250);
    return () => {
      clearInterval(id);
      base.current = read();
    };
  }, [halted, resetKey]);
  return seconds;
}

type TimerProps = {
  seconds: number;
  /** Counts down from this many seconds when set. */
  limit?: number;
  /** Not shown, but its room is kept. */
  hidden?: boolean;
};

export function Timer({ seconds, limit, hidden }: TimerProps) {
  const t = useT();
  const left = limit === undefined ? undefined : Math.max(0, limit - seconds);
  // The last 10 s of a countdown: warning colour, one soft pulse per second
  // (the digits remount on each new second, which replays the animation).
  const low = left !== undefined && left <= 10;
  return (
    <span
      class={`timer${low ? " timer--low" : ""}${hidden ? " timer--hidden" : ""}`}
      role="timer"
      aria-label={t(left === undefined ? "level.elapsed" : "level.timeLeft")}
    >
      <span key={low ? left : "clock"} class="timer__digits">
        {formatClock(left ?? seconds)}
      </span>
    </span>
  );
}
