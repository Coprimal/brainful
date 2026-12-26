import { Badges } from "../badges/Badges";
import { DayCard, LongPicks, NextDay, Trio } from "../daily/Picks";
import { RandomButton } from "../daily/RandomButton";
import { DoorsCard } from "../doors/Card";
import {
  Favorites,
  Greeting,
  Progress,
  SiteStats,
  TopFive,
  TypeCards,
} from "../home/Sections";
import { addMessages, useT } from "../i18n";
import { HomeCard } from "../iq/HomeCard";
import { LoadFailed } from "../level/LevelList";
import { useLevels } from "../level/useLevels.ts";
import { Icon } from "../ui/Icon";

addMessages({
  en: {
    "home.today": "Today",
    "home.more": "More modes",
    "home.random": "Can't decide?",
  },
  vi: {
    "home.today": "Hôm nay",
    "home.more": "Các kiểu chơi khác",
    "home.random": "Chưa biết chơi màn nào?",
  },
});

/**
 * What to play today, the puzzle types and how the player is doing. Never a
 * list of every level: that is each type's own page.
 */
export function Home() {
  const t = useT();
  const { levels, failed, retry } = useLevels();
  return (
    <section class="page-body home has-aside">
      <Greeting />
      {failed ? (
        <LoadFailed onRetry={retry} />
      ) : (
        <>
          <section class="home__part">
            <h2 class="section-title">
              {t("home.today")}
              <span class="more">
                <NextDay />
              </span>
            </h2>
            <DayCard levels={levels} />
          </section>
          <Trio levels={levels} />
          <section class="home__part">
            <h2 class="section-title">
              {t("home.more")}
              <a class="more" href="/daily">
                {t("nav.daily")}
                <Icon name="next" size={14} />
              </a>
            </h2>
            <LongPicks levels={levels} />
            <DoorsCard />
            <HomeCard />
            <div class="home__random">
              {t("home.random")}
              <RandomButton levels={levels} />
            </div>
          </section>
        </>
      )}
      <TypeCards levels={levels} />
      <Favorites levels={levels} />
      <aside class="aside aside--left">
        <Progress levels={levels} />
      </aside>
      {levels && <Badges few={4} />}
      <aside class="aside">
        <TopFive />
      </aside>
      <SiteStats levels={levels} />
    </section>
  );
}
