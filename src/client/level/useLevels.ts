import { useEffect, useState } from "preact/hooks";
import type { LevelEntry } from "../../core/level.ts";
import { datedLevels, staleness } from "./data.ts";
import { GENERATED } from "./generated.ts";

/** Kept for the visit, so coming back to a page shows it at once. */
let loaded: { levels: LevelEntry[]; at: number } | undefined;

/** How old `loaded` is; files alone never grow old. */
const age = () =>
  GENERATED && loaded ? staleness(loaded.at, Date.now()) : undefined;

const DAY_MS = 86_400_000;

/**
 * Every level; `levels` is undefined until they are here, and from midnight UTC
 * on until the new day's are: a pick from yesterday's list would be a wrong one.
 */
export function useLevels(): {
  levels: readonly LevelEntry[] | undefined;
  failed: boolean;
  retry(): void;
} {
  const [, setRenders] = useState(0);
  const [failed, setFailed] = useState(false);
  const render = () => setRenders((n) => n + 1);
  const load = (renew = false) => {
    datedLevels(renew).then(
      (all) => {
        loaded = all;
        setFailed(false);
        render();
      },
      () => setFailed(true),
    );
  };
  useEffect(() => {
    if (!loaded || age() === "day") load();
    if (!GENERATED) return;
    const look = () => {
      render(); // an old day's list goes at once
      if (age() === "day") load();
    };
    const onVisibility = () => {
      look();
      if (!document.hidden && age() === "age") load(true);
    };
    let midnight: ReturnType<typeof setTimeout>;
    // Set again after each time: one that fired a little before the day changed
    // gets the same midnight once more, but never in a tight loop.
    const arm = () => {
      const left = DAY_MS - (Date.now() % DAY_MS);
      midnight = setTimeout(
        () => {
          look();
          arm();
        },
        Math.max(left, 5),
      );
    };
    arm();
    const tick = setInterval(look, 60_000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(midnight);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  const levels = age() === "day" ? undefined : loaded?.levels;
  return {
    levels,
    failed: failed && !levels,
    retry() {
      setFailed(false);
      load();
    },
  };
}
