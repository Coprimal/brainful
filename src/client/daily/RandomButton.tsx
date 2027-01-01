import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { randomUnsolved } from "../../core/economy/daily.ts";
import { hasType } from "../../core/economy/ledger.ts";
import type { Difficulty } from "../../core/level.ts";
import type { Counts, Own, Site } from "../../core/site.ts";
import { addMessages, useT } from "../i18n";
import { typeLevels } from "../level/data.ts";
import { useGame } from "../store/game.ts";
import { offered, usePrefs } from "../store/prefs.ts";
import { Button, type TextButton } from "../ui/Button";
import { toast } from "../ui/Toast";

addMessages({
  en: { "daily.randomGo": "Surprise me" },
  vi: { "daily.randomGo": "Chọn giúp tôi" },
});

/** The solved levels, counted as the site's are. */
export function solvedCounts(
  own: Own,
  solves: Record<string, unknown>,
): Counts {
  const counts: Record<string, Partial<Record<Difficulty, number>>> = {};
  for (const { id, type, difficulty } of own.levels) {
    if (!Object.hasOwn(solves, id)) continue; // one with only a heart
    counts[type] ??= {};
    counts[type][difficulty] = (counts[type][difficulty] ?? 0) + 1;
  }
  return counts;
}

/** The levels of a type, of all difficulties. */
export const countOf = (counts: Counts[string] = {}): number =>
  Object.values(counts).reduce((sum, n) => sum + n, 0);

type Left = { type: string; left: number };

/** How many levels of `bands` are left to solve, of each type that has some. */
export function unsolved(
  site: Site,
  own: Own,
  solves: Record<string, unknown>,
  bands: readonly Difficulty[],
): Left[] {
  const solved = solvedCounts(own, solves);
  return Object.entries(site.counts).flatMap(([type, counts]) => {
    const left = bands.reduce(
      (sum, d) => sum + (counts[d] ?? 0) - (solved[type]?.[d] ?? 0),
      0,
    );
    return left > 0 ? { type, left } : [];
  });
}

/** One of `types`, which has some: each level left is as likely as any other. */
function drawn(types: readonly Left[]): Left {
  let at = Math.random() * types.reduce((sum, { left }) => sum + left, 0);
  for (const type of types) {
    at -= type.left;
    if (at < 0) return type;
  }
  return types[types.length - 1];
}

/** Opens any level the player has not solved, of the difficulties they are offered and the types they have; off once there is none. */
export function RandomButton({
  site,
  own,
  difficulty,
  ...look
}: {
  site: Site | undefined;
  own: Own | undefined;
  difficulty?: Difficulty;
} & Pick<TextButton, "variant" | "size">) {
  const t = useT();
  const { route } = useLocation();
  const { solves, ledger } = useGame();
  const bands = offered(usePrefs());
  const [busy, setBusy] = useState(false);
  const gone = useRef(false);
  useEffect(
    () => () => {
      gone.current = true;
    },
    [],
  );
  const types =
    site && own
      ? unsolved(site, own, solves, difficulty ? [difficulty] : bands).filter(
          ({ type }) => hasType(ledger, type),
        )
      : [];
  const open = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // More than one only when the counts are older than the type's list.
      for (let rest = types; rest.length > 0; ) {
        const next = drawn(rest);
        rest = rest.filter((type) => type !== next);
        const levels = await typeLevels(next.type);
        if (gone.current) return; // the player went elsewhere
        const level = randomUnsolved(
          levels.filter((l) => bands.includes(l.difficulty)),
          new Set(Object.keys(solves)),
          String(Math.random()),
          difficulty,
        );
        if (level) return route(`/play/${level.id}`);
      }
    } catch {
      if (gone.current) return;
    }
    setBusy(false);
    toast(t("common.failed"));
  };
  return (
    <Button
      size="sm"
      icon="shuffle"
      {...look}
      disabled={types.length === 0}
      aria-busy={busy}
      onClick={open}
    >
      {t("daily.randomGo")}
    </Button>
  );
}
