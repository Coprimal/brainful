import { useMemo } from "preact/hooks";
import { useLocation } from "preact-iso";
import { randomUnsolved } from "../../core/economy/daily.ts";
import { hasType } from "../../core/economy/ledger.ts";
import type { Difficulty, LevelEntry } from "../../core/level.ts";
import { addMessages, useT } from "../i18n";
import { useGame } from "../store/game.ts";
import { offered, usePrefs } from "../store/prefs.ts";
import { Button, type TextButton } from "../ui/Button";

addMessages({
  en: { "daily.randomGo": "Surprise me" },
  vi: { "daily.randomGo": "Chọn giúp tôi" },
});

/** Opens any level the player has not solved, of the difficulties they are offered and the types they have; off once there is none. */
export function RandomButton({
  levels,
  difficulty,
  ...look
}: {
  levels: readonly LevelEntry[] | undefined;
  difficulty?: Difficulty;
} & Pick<TextButton, "variant" | "size">) {
  const t = useT();
  const { route } = useLocation();
  const { solves, ledger } = useGame();
  const prefs = usePrefs();
  // The same list from render to render: it is sorted once for each.
  const shown = useMemo(() => {
    const bands = offered(prefs);
    return levels?.filter(
      (l) => bands.includes(l.difficulty) && hasType(ledger, l.type),
    );
  }, [levels, prefs, ledger]);
  const pick = (seed: string) =>
    shown
      ? randomUnsolved(shown, new Set(Object.keys(solves)), seed, difficulty)
      : null;
  return (
    <Button
      size="sm"
      icon="shuffle"
      {...look}
      disabled={!pick("")}
      onClick={() => {
        const level = pick(String(Math.random()));
        if (level) route(`/play/${level.id}`);
      }}
    >
      {t("daily.randomGo")}
    </Button>
  );
}
