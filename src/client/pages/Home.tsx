import { levels } from "../../../levels/index.ts";
import { useLocale, useT } from "../i18n";
import { clientType } from "../types/registry.ts";
import { DifficultyChip, TimedChip } from "../ui/Chip";

/** The level list: plain anchors, so a tap navigates at once. */
export function Home() {
  const t = useT();
  const locale = useLocale();
  return (
    <section class="page-body home">
      <img class="home__logo" src="/logo.png" alt="" width="96" height="96" />
      <h1 class="home__title">{t("app.name")}</h1>
      <p class="home__tagline">{t("app.tagline")}</p>
      <ul class="home__list">
        {[...levels.values()].map((level) => {
          const type = clientType(level.type);
          return (
            <li key={level.id}>
              <a
                class="home__link"
                href={`/play/${level.id}`}
                style={type ? { "--card-accent": type.accent } : undefined}
              >
                <span class="home__text">
                  <span>{level.title[locale]}</span>
                  {type && <span class="home__type">{type.name[locale]}</span>}
                </span>
                <span class="home__chips">
                  <DifficultyChip difficulty={level.difficulty} />
                  {level.timeLimit !== undefined && (
                    <TimedChip seconds={level.timeLimit} />
                  )}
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
