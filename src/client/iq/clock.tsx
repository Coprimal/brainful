import { useEffect, useRef, useState } from "preact/hooks";
import { Timer, useClock } from "../level/Timer";
import { leftOf, type Running } from "./state.ts";

/**
 * A running puzzle's time left. A new `key` sets it again: `useClock` counts
 * whole seconds from its mount, so the time left is rounded up to them and is
 * never over here before it is there. Never hidden, whatever the preferences.
 */
export function Countdown(props: {
  running: Running;
  stopped: boolean;
  onUp(): void;
}) {
  const { running, stopped, onUp } = props;
  const [limit] = useState(() => Math.ceil(leftOf(running) / 1000));
  const seconds = useClock(stopped, 0, limit);
  const up = !stopped && seconds >= limit;
  useEffect(() => {
    if (up) onUp();
  }, [up]);
  return <Timer seconds={seconds} limit={limit} />;
}

/** A second that took longer: the computer slept, and `useClock` with it. */
const SLEPT_MS = 5000;

/** Calls `wake` when the page is seen again, or after the computer slept. */
export function useWake(wake: () => void) {
  const latest = useRef(wake);
  latest.current = wake;
  useEffect(() => {
    let last = Date.now();
    const seen = () => {
      last = Date.now();
      if (!document.hidden) latest.current();
    };
    const tick = setInterval(() => {
      if (Date.now() - last > SLEPT_MS) seen();
      last = Date.now();
    }, 1000);
    // Back to a page the browser had frozen.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) seen();
    };
    document.addEventListener("visibilitychange", seen);
    addEventListener("pageshow", onShow);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", seen);
      removeEventListener("pageshow", onShow);
    };
  }, []);
}
