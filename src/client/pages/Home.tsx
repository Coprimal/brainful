import { levels, manifest } from "../../../levels/index.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { playOrder } from "../level/order.ts";
import { clientType } from "../types/registry.ts";
import { DifficultyChip, TimedChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";

addMessages({
  en: { "home.play": "Play" },
  vi: { "home.play": "Chơi" },
});

const ORDER = playOrder(manifest, levels);

/**
 * The level list in play order. Each card is one plain anchor (a tap navigates
 * at once): a header strip in the type's soft accent with its art tile and
 * name, then the level's title, chips and a Play affordance. The art is the
 * type's, never the level's board, so nothing is spoiled.
 */
export function Home() {
  const t = useT();
  const locale = useLocale();
  return (
    <section class="page-body home">
      <header class="home__hero">
        <img class="home__logo" src="/logo.png" alt="" width="40" height="40" />
        <h1 class="home__tagline">{t("app.tagline")}</h1>
      </header>
      <ul class="home__list">
        {ORDER.map((level, i) => {
          const type = clientType(level.type);
          const Art = type?.art;
          return (
            <li key={level.id} class="home__item" style={{ "--i": String(i) }}>
              <a
                class="home__card"
                href={`/play/${level.id}`}
                style={type ? { "--card-accent": type.accent } : undefined}
              >
                <span class="home__head">
                  <span class="home__art">{Art && <Art size={48} />}</span>
                  {type && <span class="home__type">{type.name[locale]}</span>}
                </span>
                <span class="home__body">
                  <span class="home__title">{level.title[locale]}</span>
                  <span class="home__chips">
                    <DifficultyChip difficulty={level.difficulty} />
                    {level.timeLimit !== undefined && (
                      <TimedChip seconds={level.timeLimit} />
                    )}
                  </span>
                  <span class="home__play">
                    {t("home.play")}
                    <Icon name="next" size={14} class="home__go" />
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <a class="home__more" href="/styleguide">
        {t("nav.styleguide")}
      </a>
    </section>
  );
}
