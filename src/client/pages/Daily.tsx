import { useState } from "preact/hooks";
import type { Difficulty } from "../../core/level.ts";
import type { Own, Site } from "../../core/site.ts";
import { DayCard, LongPicks, NextDay, Trio } from "../daily/Picks";
import { RandomButton, unsolved } from "../daily/RandomButton";
import { addMessages, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { useOwn, useSite } from "../level/useSite.ts";
import { useGame } from "../store/game.ts";
import { offered, usePrefs } from "../store/prefs.ts";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";

addMessages({
  en: {
    "daily.title": "Daily puzzles",
    "daily.archive": "Past puzzles",
    "daily.long": "Week and month",
    "daily.random": "Random level",
    "daily.randomText": "Any level you have not solved yet.",
    "daily.any": "Any",
    "daily.allDone": "You have solved all of these.",
  },
  vi: {
    "daily.title": "Câu đố hằng ngày",
    "daily.archive": "Các ngày trước",
    "daily.long": "Tuần và tháng",
    "daily.random": "Màn ngẫu nhiên",
    "daily.randomText": "Một màn bất kỳ bạn chưa giải.",
    "daily.any": "Bất kỳ",
    "daily.allDone": "Bạn đã giải hết các màn này.",
  },
});

/** /daily: the day's puzzle and trio, the week's, the month's, or any. */
export function Daily() {
  const t = useT();
  const { site, failed, retry } = useSite();
  const { own } = useOwn();
  return (
    <section class="page-body daily">
      <TabTitle text={t("daily.title")} />
      <header class="daily__head">
        <h1 class="page-title">{t("daily.title")}</h1>
        <NextDay />
      </header>
      {failed ? (
        <LoadFailed onRetry={retry} />
      ) : (
        <>
          <DayCard picks={site?.picks} />
          <a class="btn btn--secondary btn--sm daily__archive" href="/archive">
            <Icon name="calendar" size={16} />
            {t("daily.archive")}
          </a>
          <Trio picks={site?.picks} />
          <section class="daily__part">
            <h2 class="section-title">{t("daily.long")}</h2>
            <LongPicks picks={site?.picks} />
          </section>
          <RandomLevel site={site} own={own} />
        </>
      )}
    </section>
  );
}

function RandomLevel({
  site,
  own,
}: {
  site: Site | undefined;
  own: Own | undefined;
}) {
  const t = useT();
  const { solves } = useGame();
  const all = offered(usePrefs());
  // Only some types have super hard levels: no choice without one.
  const choices = all.filter(
    (d) =>
      d !== "superhard" ||
      (site && Object.values(site.counts).some((bands) => bands[d])),
  );
  const [asked, setDifficulty] = useState<Difficulty>();
  const difficulty = choices.find((d) => d === asked);
  const none =
    site &&
    own &&
    unsolved(site, own, solves, difficulty ? [difficulty] : all).length === 0;
  return (
    <section class="daily__part">
      <h2 class="section-title">{t("daily.random")}</h2>
      <p class="note">{t(none ? "daily.allDone" : "daily.randomText")}</p>
      <div class="levels__tools">
        {choices.length > 1 && (
          // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be this flex row
          <div class="segments" role="group" aria-label={t("daily.random")}>
            {[undefined, ...choices].map((d) => (
              <button
                key={d ?? "any"}
                type="button"
                class="segments__item"
                aria-pressed={d === difficulty}
                onClick={() => setDifficulty(d)}
              >
                {t(d ? `difficulty.${d}` : "daily.any")}
              </button>
            ))}
          </div>
        )}
        <RandomButton site={site} own={own} difficulty={difficulty} />
      </div>
    </section>
  );
}
