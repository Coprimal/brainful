import { useEffect, useRef } from "preact/hooks";
import { account } from "./store/game.ts";

// Visit statistics: the worker adds these reports to its totals of the day.
// They hold no ID, and nothing is kept in the browser for them.

/** Not waited for, never tried again: it is only a count. */
async function report(path: string, body: unknown) {
  try {
    await fetch(path, {
      method: "POST",
      keepalive: true, // goes on when the page is closed
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {}
}

/** The host that sent the visitor, "" without one; null: a page of ours did. */
function referrer(): string | null {
  if (!document.referrer) return "";
  const { protocol, hostname } = new URL(document.referrer);
  if (!/^https?:$/.test(protocol)) return "other"; // an app
  return hostname === location.hostname ? null : hostname;
}

/**
 * Once per page load, before the session cleans the address. Only somebody who
 * comes from outside counts: no reload, no way back, no return from signing in.
 */
export function countVisit() {
  try {
    const [entry] = performance.getEntriesByType("navigation");
    if ((entry as PerformanceNavigationTiming)?.type !== "navigate") return;
    const query = new URLSearchParams(location.search);
    if (["signedIn", "signIn", "link"].some((key) => query.has(key))) return;
    const from = referrer();
    if (from === null) return;
    const visit = { referrer: from, signedIn: account.me() !== null };
    // A tab opened in the background is a visit once it is looked at.
    const send = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", send);
      void report("/api/visits", visit);
    };
    document.addEventListener("visibilitychange", send);
    send();
  } catch {} // never in the way of the game
}

/**
 * Counts the plays of a level: started, solved, and the time the page was
 * visible. Every `runKey` is a new play; `playing` ends with it, while more
 * time can still be bought after `timeUp`. An official level's own starts and
 * solves are counted until the player's first solve.
 */
export function usePlayCount(
  type: string,
  runKey: number,
  now: {
    playing: boolean;
    timeUp: boolean;
    done: boolean;
    /** The level, unless the player has solved it before. */
    levelId?: string;
  },
) {
  const { playing, timeUp } = now;
  const latest = useRef(now);
  latest.current = now;
  const follow = useRef<() => void>(undefined);
  useEffect(() => {
    if (!playing) return;
    const { levelId } = latest.current; // of the start: a solve takes it away
    let seen = false; // a play starts once its page is visible
    let started = false; // not reported yet, as `ms`
    let ms = 0;
    let since: number | undefined; // undefined: the time stands still
    const stop = () => {
      if (since !== undefined) ms += performance.now() - since;
      since = undefined;
    };
    const send = (solved: boolean) => {
      const seconds = Math.floor(ms / 1000);
      if (seconds === 0 && !started && !solved) return;
      void report("/api/plays", {
        type,
        seconds,
        started,
        solved,
        levelId,
      });
      ms -= seconds * 1000;
      started = false;
    };
    const update = () => {
      stop();
      // Maybe the last chance: the tab may be closing.
      if (document.hidden) return send(false);
      if (!seen) started = true;
      seen = true;
      if (!latest.current.timeUp) since = performance.now();
    };
    follow.current = update;
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      follow.current = undefined;
      document.removeEventListener("visibilitychange", update);
      stop();
      send(latest.current.done);
    };
  }, [playing, runKey]);
  useEffect(() => follow.current?.(), [timeUp]);
}
