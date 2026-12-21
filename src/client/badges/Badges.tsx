import { utcDay } from "../../core/day.ts";
import { type Badge, badges } from "../../core/economy/badges.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { useLevels } from "../level/useLevels.ts";
import { useGame } from "../store/game.ts";
import { clientType, clientTypes } from "../types/registry.ts";
import { Icon, type IconName } from "../ui/Icon";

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
 * many of the closest ones and a link to the rest.
 */
export function Badges({ few }: { few?: number }) {
  const t = useT();
  const locale = useLocale();
  const state = useGame();
  const { levels, failed, retry } = useLevels();

  const today = utcDay(Date.now());
  const all = badges(Object.keys(clientTypes)).map((badge) => ({
    badge,
    count: levels ? badge.count({ ...state, levels, today }) : 0,
  }));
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
      {failed && <LoadFailed onRetry={retry} />}
      {!failed && (
        <ul class="badges" data-loading={levels ? undefined : ""}>
          {shown.map(({ badge, count }) => {
            const type = badge.type ? clientType(badge.type) : undefined;
            const done = count >= badge.goal;
            return (
              <li
                key={badge.id}
                class="badges__item"
                data-earned={done || undefined}
              >
                <span class="badges__icon">
                  <Icon
                    name={type?.icon ?? (badge.icon as IconName)}
                    size={20}
                  />
                </span>
                <span class="badges__name">
                  {type && `${type.name[locale]}: `}
                  {badge.name[locale]}
                </span>
                <span class="badges__count">
                  {done ? t("badges.earned") : `${count}/${badge.goal}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
