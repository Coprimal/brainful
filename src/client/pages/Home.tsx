import { Badges } from "../badges/Badges";
import { DayCard, LongPicks, NextDay, Trio } from "../daily/Picks";
import { DoorsMode } from "../doors/Card";
import {
  Favorites,
  Greeting,
  Progress,
  SiteStats,
  TopFive,
  TypeCards,
} from "../home/Sections";
import { Surprise } from "../home/Surprise";
import { addMessages, useT } from "../i18n";
import { HomeCard } from "../iq/HomeCard";
import { LoadFailed } from "../level/LevelList";
import { useLevels } from "../level/useLevels.ts";
import { Icon } from "../ui/Icon";

addMessages({
  en: {
    "home.today": "Today",
    "home.more": "More modes",
  },
  vi: {
    "home.today": "Hôm nay",
    "home.more": "Các kiểu chơi khác",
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
            <div class="modes">
              <DoorsMode />
              <HomeCard />
            </div>
            <div class="home__long">
              <LongPicks levels={levels} />
            </div>
          </section>
          <Surprise levels={levels} />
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
