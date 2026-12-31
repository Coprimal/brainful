import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { randomUnsolved } from "../../core/economy/daily.ts";
import type { LevelEntry } from "../../core/level.ts";
import { openSettings } from "../account/Settings";
import { openSignInToCreate } from "../account/SignIn";
import { CommunityList } from "../community/CommunityList";
import { FILTERS, typeHref, type View } from "../community/listing.ts";
import { useNewDraft } from "../create/actions.tsx";
import { newLevel } from "../create/entries.ts";
import { useOwner } from "../create/owner.ts";
import { HelpDialog } from "../help/HelpDialog";
import { TopFive } from "../home/Sections";
import { addMessages, useT } from "../i18n";
import { typeLevels } from "../level/data.ts";
import { LevelCards, ListSkeleton, LoadFailed } from "../level/LevelList";
import { TypeStats } from "../level/TypeStats";
import { BLIND } from "../level/verdict.ts";
import { LockedType, useTypeLocked } from "../shop/TypeOffer";
import { useGame } from "../store/game.ts";
import { offered, usePrefs } from "../store/prefs.ts";
import { next, openType, useSkill } from "../store/skill.ts";
import { type ClientType, clientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { ThreeDChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { Pager, pageOf } from "../ui/Pager";
import { TabTitle } from "../ui/TabTitle";

addMessages({
  en: {
    "levels.count": "{solved} of {total} solved",
    "levels.filter": "Difficulty",
    "levels.all": "All",
    "levels.play": "Play",
    "levels.random": "Random unsolved",
    "levels.none": "No levels here yet.",
    "levels.noneShown": "No levels of the shown difficulties yet.",
    "levels.hidden": "Some difficulties hidden",
    "levels.superhardOff":
      "Super hard levels are not among the levels offered to you.",
    "levels.superhardOn": "Turn on in Preferences",
    "levels.create": "Create",
    "levels.createTip": "Draw your own {type} level and test play it",
    "levels.tabs": "Whose levels",
    "levels.official": "Brainful",
    "levels.community": "Community",
    "levels.sort": "Sort by",
    "levels.new": "New",
    "levels.played": "Most played",
  },
  vi: {
    "levels.count": "Đã giải {solved} trên {total} màn",
    "levels.filter": "Độ khó",
    "levels.all": "Tất cả",
    "levels.play": "Chơi",
    "levels.random": "Màn ngẫu nhiên chưa giải",
    "levels.none": "Chưa có màn nào.",
    "levels.noneShown": "Chưa có màn nào ở các độ khó đang hiện.",
    "levels.hidden": "Một số độ khó đang ẩn",
    "levels.superhardOff":
      "Màn siêu khó không nằm trong các màn được gợi ý cho bạn.",
    "levels.superhardOn": "Bật trong Tuỳ chọn",
    "levels.create": "Tạo màn",
    "levels.createTip": "Tự vẽ một màn {type} của bạn và chơi thử",
    "levels.tabs": "Màn của ai",
    "levels.official": "Brainful",
    "levels.community": "Cộng đồng",
    "levels.sort": "Sắp xếp",
    "levels.new": "Mới nhất",
    "levels.played": "Chơi nhiều nhất",
  },
});

const PAGE_SIZE = 24;

/**
 * /type/:type: every level of one type, 24 a page, and in a second tab the
 * players' own when the type has an editor; the URL keeps the tab, the filter,
 * the sort and the page.
 */
export function Levels({ type = "" }: { type?: string }) {
  const t = useT();
  const client = clientType(type);
  const locked = useTypeLocked();
  if (!client) {
    return (
      <section class="page-body">
        <TabTitle text={t("common.notFound")} />
        <h1 class="page-title">{t("common.notFound")}</h1>
        <a class="back" href="/">
          {t("nav.home")}
        </a>
      </section>
    );
  }
  if (locked(type)) return <LockedType type={type} client={client} />;
  return <TypeLevels key={type} type={type} client={client} />;
}

function TypeLevels({ type, client }: { type: string; client: ClientType }) {
  const t = useT();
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

  const tab =
    client.editor && query.tab === "community" ? "community" : undefined;
  const prefs = usePrefs();
  const { difficulties } = prefs;
  const some = difficulties.length < FILTERS.length;
  // Super hard has its tab also while it is off, so that it can be found; the
  // players' own levels are never super hard.
  const bands =
    !tab && levels?.some((l) => l.difficulty === "superhard")
      ? [...difficulties, "superhard" as const]
      : difficulties;
  // One without a tab counts as All, which is what the player is offered.
  const difficulty = bands.find((d) => d === query.difficulty);
  const all = tab ? difficulties : offered(prefs);
  const wanted = difficulty ? [difficulty] : all;
  const shown = (levels ?? []).filter((l) => wanted.includes(l.difficulty));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const sort = tab && query.sort === "played" ? "played" : undefined;
  const asked = pageOf(query.page);
  const page = tab ? asked : Math.min(pages, asked);
  useLayoutEffect(() => scrollTo(0, 0), [page]);

  // Another tab, filter or sort starts at its first page.
  const href = (to: View) => typeHref(type, { tab, difficulty, sort, ...to });
  const solved = new Set(Object.keys(solves));
  const left = shown.some((l) => !solved.has(l.id));
  const random = () => {
    const level = randomUnsolved(shown, solved, String(Math.random()));
    if (level) route(`/play/${level.id}`);
  };
  // The level left open, else the one that suits the player.
  const { open } = useSkill().get(type) ?? {};
  useEffect(() => {
    if (levels) openType(type, levels, solves);
  }, [levels, solves]);
  const playId = levels?.some((l) => l.id === open && !solved.has(l.id))
    ? open
    : next(type, levels ?? [], solves, offered(prefs));
  const Art = client.art;

  return (
    <section class={tab ? "page-body" : "page-body has-aside"}>
      <TabTitle text={t(client.name)} />
      <header class="levels__head">
        <span class="lcard__art" style={{ "--card-accent": client.accent }}>
          <Art size={48} />
        </span>
        <div class="levels__title">
          <div class="levels__name">
            <h1 class="page-title">{t(client.name)}</h1>
            {client.is3d && <ThreeDChip />}
          </div>
          <p class="note">
            {levels
              ? t("levels.count", {
                  solved: String(levels.filter((l) => solved.has(l.id)).length),
                  total: String(levels.length),
                })
              : "\u00a0"}
          </p>
        </div>
        <div class="levels__acts">
          {client.editor && (
            <CreateButton
              type={type}
              name={t(client.name)}
              editor={client.editor}
            />
          )}
          <Button
            variant="secondary"
            size="sm"
            class="levels__help"
            onClick={() => setHelpOpen(true)}
          >
            <Icon name="help" size={20} />
            <span>{t("level.help")}</span>
          </Button>
        </div>
      </header>
      {client.editor && (
        <nav class="segments levels__tabs" aria-label={t("levels.tabs")}>
          {([undefined, "community"] as const).map((of) => (
            <a
              key={of ?? "official"}
              class="segments__item"
              href={href({ tab: of, sort: undefined })}
              aria-current={of === tab ? "true" : undefined}
            >
              {t(`levels.${of ?? "official"}`)}
            </a>
          ))}
        </nav>
      )}
      <div class="levels__tools">
        <div class="levels__filter">
          {!BLIND && bands.length > 1 && (
            <nav class="segments" aria-label={t("levels.filter")}>
              {[undefined, ...bands].map((d) => (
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
          )}
          {some && (
            <button
              type="button"
              class="levels__hidden"
              onClick={() => openSettings("preferences")}
            >
              {t("levels.hidden")}
            </button>
          )}
        </div>
        {tab ? (
          <nav class="segments" aria-label={t("levels.sort")}>
            {([undefined, "played"] as const).map((by) => (
              <a
                key={by ?? "new"}
                class="segments__item"
                href={href({ sort: by })}
                aria-current={by === sort ? "true" : undefined}
              >
                {t(`levels.${by ?? "new"}`)}
              </a>
            ))}
          </nav>
        ) : (
          <div class="levels__go">
            {playId && (
              <a class="btn btn--primary btn--sm" href={`/play/${playId}`}>
                <Icon name="play" size={16} />
                {t("levels.play")}
              </a>
            )}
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
        )}
      </div>
      {tab ? (
        <CommunityList
          key={`${wanted} ${sort}`}
          of={{ type }}
          difficulties={wanted}
          sort={sort}
          page={page}
          href={(n) => href({ page: n })}
        />
      ) : (
        <>
          {difficulty === "superhard" && !prefs.superhard && (
            <p class="note">
              {t("levels.superhardOff")}{" "}
              <button
                type="button"
                class="levels__hidden"
                onClick={() => openSettings("preferences")}
              >
                {t("levels.superhardOn")}
              </button>
            </p>
          )}
          {!levels && !failed && <ListSkeleton count={6} />}
          {failed && <LoadFailed onRetry={load} />}
          {levels && shown.length === 0 && (
            <p class="note">
              {t(
                some && !difficulty && levels.length > 0
                  ? "levels.noneShown"
                  : "levels.none",
              )}
            </p>
          )}
          {shown.length > 0 && (
            <LevelCards
              levels={shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
            />
          )}
          <Pager page={page} pages={pages} href={(n) => href({ page: n })} />
          <aside class="aside aside--left">
            <div class="aside__stack">
              {!failed && <TypeStats type={type} levels={levels} />}
            </div>
          </aside>
          <aside class="aside">
            <div class="aside__stack">
              <TopFive type={type} />
              <TopFive tab="all" type={type} />
            </div>
          </aside>
        </>
      )}
      {helpOpen && (
        <HelpDialog
          guide={client.guide}
          typeName={client.name.en}
          complex={client.complexGuide}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </section>
  );
}

/** Opens a new draft of this type; a guest is asked to sign in first. */
function CreateButton({
  type,
  name,
  editor,
}: {
  type: string;
  name: string;
  editor: NonNullable<ClientType["editor"]>;
}) {
  const t = useT();
  const { route } = useLocation();
  const owner = useOwner();
  const { busy, make } = useNewDraft();
  return (
    <Button
      variant="secondary"
      size="sm"
      icon="pencil"
      class="levels__create"
      data-tip={t("levels.createTip", { type: name })}
      disabled={busy !== null}
      aria-busy={busy !== null}
      onClick={() => {
        if (owner) {
          make(type, () =>
            newLevel(owner.id, type, editor, t("create.untitled")),
          );
        } else if (owner === null) openSignInToCreate();
        else route("/create"); // it waits there for the answer
      }}
    >
      {t("levels.create")}
    </Button>
  );
}
