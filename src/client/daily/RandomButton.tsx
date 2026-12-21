import { useLocation } from "preact-iso";
import { randomUnsolved } from "../../core/economy/daily.ts";
import type { Difficulty, LevelEntry } from "../../core/level.ts";
import { addMessages, useT } from "../i18n";
import { useGame } from "../store/game.ts";
import { Button } from "../ui/Button";

addMessages({
  en: { "daily.randomGo": "Surprise me" },
  vi: { "daily.randomGo": "Chọn giúp tôi" },
});

/** Opens any level the player has not solved; off once there is none. */
export function RandomButton({
  levels,
  difficulty,
}: {
  levels: readonly LevelEntry[] | undefined;
  difficulty?: Difficulty;
}) {
  const t = useT();
  const { route } = useLocation();
  const { solves } = useGame();
  const pick = (seed: string) =>
    levels
      ? randomUnsolved(levels, new Set(Object.keys(solves)), seed, difficulty)
      : null;
  return (
    <Button
      size="sm"
      icon="shuffle"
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
