import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { addDays, utcDay } from "../../core/day.ts";
import type { MonthPicks, Own, Site } from "../../core/site.ts";
import { isStatus } from "../api.ts";
import { game as store, useGame } from "../store/game.ts";
import {
  covers,
  type Game,
  heldFor,
  isWhole,
  month,
  ownFor,
  site,
} from "./site.ts";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

const today = () => utcDay(Date.now());

/** `look` at midnight UTC, once a minute, and when the tab shows again. */
function useLook(look: (shown: boolean) => void) {
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    let midnight: ReturnType<typeof setTimeout>;
    // Set again after each time: one that fired a little before the day changed
    // gets the same midnight once more, but never in a tight loop.
    const arm = () => {
      const left = DAY_MS - (Date.now() % DAY_MS);
      midnight = setTimeout(
        () => {
          latest.current(false);
          arm();
        },
        Math.max(left, 5),
      );
    };
    arm();
    const tick = setInterval(() => latest.current(false), MINUTE_MS);
    const onVisibility = () => {
      if (!document.hidden) latest.current(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(midnight);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
}

/** Kept for the visit, so coming back to a page shows it at once. */
let loaded: Site | undefined;

/**
 * The counts and picks of today; undefined until they are here, and from
 * midnight UTC on until the new day's are: a pick of yesterday would be wrong.
 */
export function useSite(): {
  site: Site | undefined;
  failed: boolean;
  retry(): void;
} {
  const [, setRenders] = useState(0);
  const [failed, setFailed] = useState(false);
  const render = () => setRenders((n) => n + 1);
  /** When the server first refused the new day. */
  const refused = useRef<number | undefined>(undefined);
  const load = (renew = false) => {
    const day = today();
    site(day, renew).then(
      (answer) => {
        // Yesterday's may come late: never in place of today's.
        if (answer.day === today() || loaded?.day !== today()) loaded = answer;
        refused.current = undefined;
        setFailed(false);
        render();
      },
      (e) => {
        // A clock a little ahead asks for the server's tomorrow: not a failure
        // yet, the next look may be past the server's midnight too.
        if (isStatus(e, 400) && loaded?.day === addDays(day, -1)) {
          refused.current ??= Date.now();
          if (Date.now() - refused.current < MINUTE_MS) return;
        }
        setFailed(true);
      },
    );
  };
  useEffect(() => load(), []);
  useLook((shown) => {
    const missing = loaded?.day !== today();
    if (missing) render(); // an old day's goes at once
    // `site` itself knows whether the one it holds is old.
    if (missing || shown) load(shown);
  });
  const now = loaded?.day === today() ? loaded : undefined;
  return {
    site: now,
    failed: failed && !now,
    retry() {
      setFailed(false);
      load();
    },
  };
}

/** The newest answer, kept for the visit, with the game it was asked for. */
let latest: { own: Own; game: Game } | undefined;

/**
 * The levels of the player's game and the picks of their days; undefined until
 * they are those of the game as it is now (`heldFor`).
 */
export function useOwn(): {
  own: Own | undefined;
  failed: boolean;
  retry(): void;
} {
  const game = useGame();
  const [, setRenders] = useState(0);
  const [failed, setFailed] = useState(false);
  /** Undefined once the page has left: its answer may be older than `latest`. */
  const current = useRef<Game | undefined>(game);
  current.current = game;
  useEffect(
    () => () => {
      current.current = undefined;
    },
    [],
  );
  const load = () => {
    const asked = current.current;
    if (!asked) return;
    // Another player's by now: the render with the new game asks.
    if (asked !== store.state()) return;
    if (latest && covers(latest.own, asked)) return;
    ownFor(asked).then(
      (own) => {
        if (current.current !== asked) return; // asked again for the new game
        latest = { own, game: asked };
        setFailed(false);
        setRenders((n) => n + 1);
      },
      () => {
        if (current.current === asked) setFailed(true);
      },
    );
  };
  useEffect(() => {
    setFailed(false); // it was another game's
    load();
  }, [game]);
  useLook(load);
  // The newest answer is also the one before, until the next is here.
  const own = heldFor(latest, latest, game);
  return {
    own,
    failed: failed && !own,
    retry() {
      setFailed(false);
      load();
    },
  };
}

/** The past puzzles of a month; undefined until those of `month` are here. */
export function useMonth(asked: string | undefined): {
  picks: MonthPicks | undefined;
  failed: boolean;
  retry(): void;
} {
  /** Without `picks`: that month failed. */
  const [got, setGot] = useState<{ asked?: string; picks?: MonthPicks }>();
  const [tries, setTries] = useState(0);
  const [day, setDay] = useState(today);
  /** From when on a look asks again: for a failure, or a month a day short. */
  const again = useRef(Number.POSITIVE_INFINITY);
  useLook(() => {
    setDay(today()); // the month grows by a day
    if (Date.now() >= again.current) setTries((n) => n + 1);
  });
  // Before the paint: a month that is in memory shows without a placeholder.
  useLayoutEffect(() => {
    let live = true;
    const at = Date.now();
    again.current = Number.POSITIVE_INFINITY; // not while it is on its way
    month(asked).then(
      (picks) => {
        if (!live) return;
        // Once a minute at most: a day without a puzzle is short for good. A
        // second less, for a look that comes a little early.
        if (!isWhole(picks, asked, today())) {
          again.current = at + MINUTE_MS - 1_000;
        }
        setGot({ asked, picks });
      },
      () => {
        if (!live) return;
        again.current = 0;
        // What there is stays: it is right, only a day short.
        setGot((old) => (old?.asked === asked && old?.picks ? old : { asked }));
      },
    );
    return () => {
      live = false;
    };
  }, [asked, day, tries]);
  const now = got?.asked === asked ? got : undefined;
  return {
    picks: now?.picks,
    failed: now !== undefined && !now.picks,
    retry() {
      setGot(undefined);
      setTries((n) => n + 1);
    },
  };
}
