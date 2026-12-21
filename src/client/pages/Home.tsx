import { useEffect, useState } from "preact/hooks";
import type { LevelEntry } from "../../core/level.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { levelCode } from "../level/code.ts";
import { typeLevels } from "../level/data.ts";
import { solvedIds } from "../level/solved.ts";
import { clientType, clientTypes } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";

addMessages({
  en: {
    "home.play": "Play",
    "home.solved": "Solved",
    "home.timed": "Timed",
    "home.failed": "The levels could not load.",
    "home.retry": "Try again",
  },
  vi: {
    "home.play": "Chơi",
    "home.solved": "Đã giải",
    "home.timed": "Có tính thời gian",
    "home.failed": "Không tải được danh sách màn chơi.",
    "home.retry": "Thử lại",
  },
});

/** Newest type first: the registry lists types in the order they were added. */
const TYPES = Object.keys(clientTypes).reverse();

/** Kept for the visit, so coming back to Home shows the list at once. */
let loaded: LevelEntry[] | undefined;

async function loadLevels(): Promise<LevelEntry[]> {
  loaded = (await Promise.all(TYPES.map(typeLevels))).flat();
  return loaded;
}

/** The list before its data: cards of the same shape, softly shimmering. */
function ListSkeleton() {
  const t = useT();
  return (
    <ul class="home__list" aria-busy="true" aria-label={t("common.loading")}>
      {TYPES.map((type) => (
        <li key={type} class="skel skel--card" />
      ))}
    </ul>
  );
}

/**
 * The level list, newest type first. Each card is one plain anchor (a tap
 * navigates at once): a header strip in the type's soft accent with its art tile and
 * name and number ("Balance #2"), then its difficulty chip and a clock icon when
 * timed (the limit itself is not shown), and a Play affordance. The art is the type's, never the level's board, so nothing is
 * spoiled. A level solved in this browser gets a green check and a dimmed card (full again on hover).
 */
export function Home() {
  const t = useT();
  const locale = useLocale();
  const solved = solvedIds();
  const [levels, setLevels] = useState(loaded);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    loadLevels().then(setLevels, () => setFailed(true));
  };
  useEffect(() => {
    if (!levels) load();
  }, []);
  return (
    <section class="page-body home">
      <header class="home__hero">
        <img class="home__logo" src="/logo.png" alt="" width="40" height="40" />
        <h1 class="home__tagline">{t("app.tagline")}</h1>
      </header>
      {!levels && !failed && <ListSkeleton />}
      {failed && (
        <div class="home__failed" role="alert">
          <p>{t("home.failed")}</p>
          <Button variant="secondary" size="sm" onClick={load}>
            {t("home.retry")}
          </Button>
        </div>
      )}
      {levels && (
        <ul class="home__list">
          {levels.map((level, i) => {
            const type = clientType(level.type);
            const Art = type?.art;
            const done = solved.has(level.id);
            return (
              <li
                key={level.id}
                class={done ? "home__item is-solved" : "home__item"}
                style={{ "--i": String(i) }}
              >
                <a
                  class="home__card"
                  href={`/play/${level.id}`}
                  style={type ? { "--card-accent": type.accent } : undefined}
                >
                  <span class="home__head">
                    <span class="home__art">{Art && <Art size={48} />}</span>
                    <span class="home__meta">
                      <span class="home__type">
                        {type && `${type.name[locale]} `}
                        <span class="home__no">{levelCode(level)}</span>
                      </span>
                      <span class="home__chips">
                        <DifficultyChip difficulty={level.difficulty} />
                        {level.timeLimit !== undefined && (
                          <span class="home__timed">
                            <Icon
                              name="clock"
                              size={16}
                              title={t("home.timed")}
                            />
                            <span class="home__tip" aria-hidden="true">
                              {t("home.timed")}
                            </span>
                          </span>
                        )}
                      </span>
                    </span>
                    {done && <span class="home__sr">{t("home.solved")}</span>}
                  </span>
                  <span class="home__body">
                    <span class="home__play">
                      {t("home.play")}
                      <Icon name="next" size={14} class="home__go" />
                    </span>
                  </span>
                </a>
                {done && (
                  <span class="home__done" aria-hidden="true">
                    <Icon name="check" size={14} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <a class="home__more" href="/styleguide">
        {t("nav.styleguide")}
      </a>
    </section>
  );
}
