import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { badges } from "../../core/economy/badges.ts";
import { BadgeItem } from "../badges/Badges";
import { MedalColors } from "../badges/Medal";
import { CommunityList } from "../community/CommunityList";
import { FILTERS, playerHref } from "../community/listing.ts";
import { type PublicPlayer, publicPlayer } from "../community/player.ts";
import { addMessages, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { clientType, clientTypes } from "../types/registry.ts";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { pageOf } from "../ui/Pager";
import { TabTitle } from "../ui/TabTitle";

addMessages({
  en: {
    "public.gone": "This player has no page",
    "public.private": "This player keeps their stats private.",
    "public.stars": "Stars earned",
    "public.solved": "Levels solved",
    "public.doors": "Doors opened",
    "public.streak": "Day streak",
    "public.best": "Best streak",
    "public.levels": "Published levels",
    "public.byType": "Solved by difficulty and type",
    "public.badges": "Badges",
  },
  vi: {
    "public.gone": "Người chơi này không có trang riêng",
    "public.private": "Người chơi này không công khai thống kê.",
    "public.stars": "Sao đã kiếm",
    "public.solved": "Màn đã giải",
    "public.doors": "Cửa đã mở",
    "public.streak": "Chuỗi ngày",
    "public.best": "Chuỗi dài nhất",
    "public.levels": "Màn đã đăng",
    "public.byType": "Đã giải theo độ khó và loại",
    "public.badges": "Huy hiệu",
  },
});

/** /player/:id: what a player shows to everybody. */
export const Player = ({ id = "" }: { id?: string }) => (
  <PublicPage key={id} id={id} />
);

function PublicPage({ id }: { id: string }) {
  const t = useT();
  const page = pageOf(useLocation().query.page);
  const [player, setPlayer] = useState<PublicPlayer | "gone" | "failed">();
  const [total, setTotal] = useState<number>();
  const load = () => {
    setPlayer(undefined);
    publicPlayer(id).then(setPlayer, () => setPlayer("failed"));
  };
  useEffect(load, []);
  useLayoutEffect(() => scrollTo(0, 0), [page]);

  if (player === "gone") {
    return (
      <section class="page-body">
        <TabTitle text={t("public.gone")} />
        <h1 class="page-title">{t("public.gone")}</h1>
        <a class="back" href="/">
          {t("nav.home")}
        </a>
      </section>
    );
  }
  if (player === "failed") {
    return (
      <section class="page-body">
        <LoadFailed onRetry={load} />
      </section>
    );
  }
  const stats = player?.stats;
  return (
    <section class="page-body profile">
      {player && <TabTitle text={player.nickname} />}
      <h1 class="page-title public__name">
        <bdi>{player?.nickname ?? "\u00a0"}</bdi>
      </h1>
      <Totals stats={stats} />
      <section class="profile__part">
        <h2 class="section-title">
          {t("public.levels")}
          {total !== undefined && <span class="chip">{total}</span>}
        </h2>
        <CommunityList
          of={{ player: id }}
          page={page}
          href={(n) => playerHref(id, n)}
          onList={(list) => setTotal(list?.total)}
        />
      </section>
      {stats?.solved && <ByType solved={stats.solved} />}
      {stats?.badges && <Earned ids={stats.badges} />}
    </section>
  );
}

type Stats = PublicPlayer["stats"];

function Totals({ stats }: { stats: Stats | undefined }) {
  const t = useT();
  if (!stats) {
    return (
      <div class="stats public__stats" aria-busy="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} class="skel public__wait" />
        ))}
      </div>
    );
  }
  if (Object.keys(stats).length === 0) {
    return <p class="note">{t("public.private")}</p>;
  }
  const { stars, solved, doors, streak } = stats;
  const tiles = [
    ["star", "public.stars", stars],
    [
      "check",
      "public.solved",
      solved && solved.easy + solved.medium + solved.hard + solved.superhard,
    ],
    ["flag", "public.doors", doors],
    ["flame", "public.streak", streak?.current],
    ["trophy", "public.best", streak?.best],
  ] as const;
  const shown = tiles.filter(([, , value]) => value !== undefined);
  if (shown.length === 0) return null; // only other parts
  return (
    <dl class="stats public__stats">
      {shown.map(([icon, label, value]) => (
        <div key={label} class="stats__item">
          <dt>
            <Icon name={icon} size={16} class={`stat__${icon}`} />
            {t(label)}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ByType({ solved }: { solved: NonNullable<Stats["solved"]> }) {
  const t = useT();
  const types = Object.entries(solved.types)
    .flatMap(([type, n]) => {
      const client = clientType(type);
      return client ? [{ type, n, client }] : [];
    })
    .sort((a, b) => b.n - a.n);
  if (types.length === 0) return null;
  return (
    <section class="profile__part">
      <h2 class="section-title">{t("public.byType")}</h2>
      <ul class="public__counts">
        {FILTERS.map((d) => (
          <li key={d}>
            <DifficultyChip difficulty={d} />
            {solved[d]}
          </li>
        ))}
        {solved.superhard > 0 && (
          <li>
            <DifficultyChip difficulty="superhard" />
            {solved.superhard}
          </li>
        )}
      </ul>
      <ul class="public__types">
        {types.map(({ type, n, client: { art: Art, name } }) => (
          <li key={type}>
            <a href={`/type/${type}`}>
              <Art size={32} />
              <span data-name={t(name)}>{t(name)}</span>
              <b>{n}</b>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Earned({ ids }: { ids: readonly string[] }) {
  const t = useT();
  const earned = badges(Object.keys(clientTypes)).filter((b) =>
    ids.includes(b.id),
  );
  if (earned.length === 0) return null;
  return (
    <section class="profile__part">
      <h2 class="section-title">
        {t("public.badges")}
        <span class="chip">{earned.length}</span>
      </h2>
      <MedalColors />
      <ul class="badges">
        {earned.map((badge) => (
          <BadgeItem key={badge.id} badge={badge} />
        ))}
      </ul>
    </section>
  );
}
