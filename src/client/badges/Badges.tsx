import { useMemo } from "preact/hooks";
import { utcDay } from "../../core/day.ts";
import { type Badge, badgeCounts } from "../../core/economy/badges.ts";
import { useAdmin } from "../admin.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { useLevels } from "../level/useLevels.ts";
import { useGame } from "../store/game.ts";
import { clientType, clientTypes } from "../types/registry.ts";
import { Icon } from "../ui/Icon";
import { Medal, MedalColors } from "./Medal";
import { SHAPES } from "./shapes";

addMessages({
  en: {
    "badges.title": "Badges",
    "badges.next": "Next badges",
    "badges.earned": "Earned",
    "badges.all": "All badges",
  },
  vi: {
    "badges.title": "Huy hiệu",
    "badges.next": "Huy hiệu sắp đạt",
    "badges.earned": "Đã đạt",
    "badges.all": "Mọi huy hiệu",
  },
});

/** "total-25" and "total-100" are the same badge with a higher goal. */
const series = (badge: Badge) => badge.id.replace(/-\d+$/, "");

/**
 * The badges earned, then the next one of each kind; with `few`, only that
 * many of the closest ones and a link to the rest. Admin mode shows every one
 * in full color, to look at; the counts stay the player's own.
 */
export function Badges({ few }: { few?: number }) {
  const t = useT();
  const state = useGame();
  const { levels, failed, retry } = useLevels();

  const admin = useAdmin() && !few;

  const today = utcDay(Date.now());
  const all = useMemo(
    () =>
      badgeCounts(
        { ...state, levels: levels ?? [], today },
        Object.keys(clientTypes),
      ),
    [state, levels, today],
  );
  const earned = all.filter(({ badge, count }) => count >= badge.goal);
  const next = all.filter(
    (b, i) =>
      b.count < b.badge.goal &&
      !all.slice(0, i).some(
        // An easier one of the same kind comes first.
        (o) => o.count < o.badge.goal && series(o.badge) === series(b.badge),
      ),
  );
  const near = ({ badge, count }: (typeof all)[number]) => count / badge.goal;
  const shown = few
    ? next.sort((a, b) => near(b) - near(a)).slice(0, few)
    : admin
      ? all
      : [...earned, ...next];
  return (
    <section class="profile__part" aria-busy={!levels && !failed}>
      <h2 class="section-title">
        {t(few ? "badges.next" : "badges.title")}
        {levels && (
          <span class="chip">
            {earned.length}/{all.length}
          </span>
        )}
        {few && (
          <a class="more" href="/profile">
            {t("badges.all")}
            <Icon name="next" size={14} />
          </a>
        )}
      </h2>
      <MedalColors />
      {failed && <LoadFailed onRetry={retry} />}
      {!failed && (
        <ul
          class="badges"
          data-few={few ? "" : undefined}
          data-loading={levels ? undefined : ""}
        >
          {shown.map(({ badge, count }) => (
            <BadgeItem
              key={badge.id}
              badge={badge}
              count={count}
              full={admin}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** One badge; without a `count` an earned one. `full`: in color all the same. */
export function BadgeItem({
  badge,
  count,
  full,
}: {
  badge: Badge;
  count?: number;
  full?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const type = badge.type ? clientType(badge.type) : undefined;
  const done = count === undefined || count >= badge.goal;
  return (
    <li class="badges__item" data-earned={done || undefined}>
      <Medal
        shape={type?.medal ?? SHAPES[badge.icon]}
        share={full || count === undefined ? 1 : count / badge.goal}
        number={badge.goal > 1 ? badge.goal : undefined}
      />
      <span class="badges__name">
        {type && `${type.name[locale]}: `}
        {badge.name[locale]}
      </span>
      {count !== undefined && (
        <span class="badges__count">
          {done ? t("badges.earned") : `${count}/${badge.goal}`}
        </span>
      )}
    </li>
  );
}
