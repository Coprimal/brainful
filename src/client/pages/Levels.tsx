import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { randomUnsolved } from "../../core/economy/daily.ts";
import type { Difficulty, LevelEntry } from "../../core/level.ts";
import { HelpDialog } from "../help/HelpDialog";
import { addMessages, useLocale, useT } from "../i18n";
import { typeLevels } from "../level/data.ts";
import { LevelCards, ListSkeleton, LoadFailed } from "../level/LevelList";
import { useGame } from "../store/game.ts";
import { type ClientType, clientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";

addMessages({
  en: {
    "levels.count": "{solved} of {total} solved",
    "levels.filter": "Difficulty",
    "levels.all": "All",
    "levels.random": "Random unsolved",
    "levels.none": "No levels here yet.",
    "levels.pages": "Pages",
    "levels.page": "Page {n} of {total}",
    "levels.prev": "Previous",
    "levels.next": "Next",
  },
  vi: {
    "levels.count": "Đã giải {solved} trên {total} màn",
    "levels.filter": "Độ khó",
    "levels.all": "Tất cả",
    "levels.random": "Màn ngẫu nhiên chưa giải",
    "levels.none": "Chưa có màn nào.",
    "levels.pages": "Trang",
    "levels.page": "Trang {n} trên {total}",
    "levels.prev": "Trước",
    "levels.next": "Sau",
  },
});

const PAGE_SIZE = 24;
const FILTERS = ["easy", "medium", "hard"] as const;

/** /type/:type: every level of one type, 24 a page; the URL keeps the filter and the page. */
export function Levels({ type = "" }: { type?: string }) {
  const t = useT();
  const client = clientType(type);
  if (!client) {
    return (
      <section class="page-body">
        <h1 class="page-title">{t("common.notFound")}</h1>
        <a class="back" href="/">
          {t("nav.home")}
        </a>
      </section>
    );
  }
  return <TypeLevels key={type} type={type} client={client} />;
}

function TypeLevels({ type, client }: { type: string; client: ClientType }) {
  const t = useT();
  const locale = useLocale();
  const { query, route } = useLocation();
  const { solves } = useGame();
  const [levels, setLevels] = useState<LevelEntry[]>();
  const [failed, setFailed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const load = () => {
    setFailed(false);
    typeLevels(type).then(setLevels, () => setFailed(true));
  };
  useEffect(load, []);

  const difficulty = FILTERS.find((d) => d === query.difficulty);
  const shown = (levels ?? []).filter(
    (l) => difficulty === undefined || l.difficulty === difficulty,
  );
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(
    pages,
    Math.max(1, Math.trunc(Number(query.page)) || 1),
  );
  useLayoutEffect(() => scrollTo(0, 0), [page]);

  const href = (to: { difficulty?: Difficulty; page?: number }) => {
    const q = new URLSearchParams();
    if (to.difficulty) q.set("difficulty", to.difficulty);
    if (to.page && to.page > 1) q.set("page", String(to.page));
    return `/type/${type}${q.size > 0 ? `?${q}` : ""}`;
  };
  const solved = new Set(Object.keys(solves));
  const left = shown.some((l) => !solved.has(l.id));
  const random = () => {
    const level = randomUnsolved(shown, solved, String(Math.random()));
    if (level) route(`/play/${level.id}`);
  };
  const Art = client.art;

  return (
    <section class="page-body">
      <header class="levels__head">
        <span class="lcard__art" style={{ "--card-accent": client.accent }}>
          <Art size={48} />
        </span>
        <div class="levels__title">
          <h1 class="page-title">{client.name[locale]}</h1>
          <p class="note">
            {levels
              ? t("levels.count", {
                  solved: String(levels.filter((l) => solved.has(l.id)).length),
                  total: String(levels.length),
                })
              : "\u00a0"}
          </p>
        </div>
        <Button
          variant="icon"
          icon="help"
          label={t("level.help")}
          onClick={() => setHelpOpen(true)}
        />
      </header>
      <div class="levels__tools">
        <nav class="segments" aria-label={t("levels.filter")}>
          {[undefined, ...FILTERS].map((d) => (
            <a
              key={d ?? "all"}
              class="segments__item"
              href={href({ difficulty: d })}
              aria-current={d === difficulty ? "true" : undefined}
            >
              {t(d ? `difficulty.${d}` : "levels.all")}
            </a>
          ))}
        </nav>
        <Button
          variant="secondary"
          size="sm"
          icon="shuffle"
          disabled={!left}
          onClick={random}
        >
          {t("levels.random")}
        </Button>
      </div>
      {!levels && !failed && <ListSkeleton count={6} />}
      {failed && <LoadFailed onRetry={load} />}
      {levels && shown.length === 0 && <p class="note">{t("levels.none")}</p>}
      {shown.length > 0 && (
        <LevelCards
          levels={shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        />
      )}
      {pages > 1 && (
        <nav class="pager" aria-label={t("levels.pages")}>
          <PageLink
            to={page > 1 ? href({ difficulty, page: page - 1 }) : undefined}
          >
            <Icon name="back" size={16} />
            {t("levels.prev")}
          </PageLink>
          <span class="pager__at">
            {t("levels.page", { n: String(page), total: String(pages) })}
          </span>
          <PageLink
            to={page < pages ? href({ difficulty, page: page + 1 }) : undefined}
          >
            {t("levels.next")}
            <Icon name="next" size={16} />
          </PageLink>
        </nav>
      )}
      {helpOpen && (
        <HelpDialog
          type={type}
          guide={client.guide}
          complex={client.complexGuide}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </section>
  );
}

/** A link styled as a button; without `to` it is a disabled one. */
function PageLink({
  to,
  children,
}: {
  to: string | undefined;
  children: preact.ComponentChildren;
}) {
  const cls = "btn btn--secondary btn--sm";
  return to ? (
    <a class={cls} href={to}>
      {children}
    </a>
  ) : (
    <button type="button" class={cls} disabled>
      {children}
    </button>
  );
}
