import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { utcDay } from "../../core/day.ts";
import { type Badge, badgeCounts } from "../../core/economy/badges.ts";
import { byLatest } from "../../core/economy/latest.ts";
import { openSignIn } from "../account/SignIn";
import { useAdmin, useAdminAnswer } from "../admin.ts";
import { addMessages, type Language, useLanguage, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { useLevels } from "../level/useLevels.ts";
import { useGame, useMe } from "../store/game.ts";
import { clientType, clientTypes } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Medal, MedalColors } from "./Medal";
import { badgeName } from "./name.ts";
import { SHAPES } from "./shapes";

addMessages({
  en: {
    "badges.title": "Badges",
    "badges.next": "Next badges",
    "badges.earned": "Earned",
    "badges.all": "All badges",
    "badges.showAll": "Show all badges",
    "badges.guest": "Sign in to collect badges as you play.",
  },
  vi: {
    "badges.title": "Huy hiệu",
    "badges.next": "Huy hiệu sắp đạt",
    "badges.earned": "Đã đạt",
    "badges.all": "Mọi huy hiệu",
    "badges.showAll": "Xem tất cả huy hiệu",
    "badges.guest": "Đăng nhập để sưu tầm huy hiệu khi chơi.",
  },
});

/** "total-25" and "total-100" are the same badge with a higher goal. */
const series = (badge: Badge) => badge.id.replace(/-\d+$/, "");

/** How many badges the profile shows; the rest are in the dialog. */
const LATEST = 10;

/**
 * The badges of a signed-in player, or of admin mode. A guest sees only that
 * there are some, and how to get them.
 */
export function Badges({ few }: { few?: number }) {
  const me = useMe();
  const admin = useAdminAnswer();
  if (me || admin) return <OwnBadges few={few} />;
  // Not known yet: the invitation must not flash in admin mode.
  return <LockedBadges few={few} invite={admin === false} />;
}

/** Gray medals without a name or a count, and the way to sign in. */
function LockedBadges({ few, invite }: { few?: number; invite: boolean }) {
  const t = useT();
  return (
    <section class="profile__part">
      <h2 class="section-title">{t("badges.title")}</h2>
      <MedalColors />
      <ul class="badges" data-few={few ? "" : undefined} aria-hidden="true">
        {Object.entries(SHAPES)
          .slice(0, few ?? LATEST)
          .map(([name, shape]) => (
            <li key={name} class="badges__item">
              <Medal shape={shape} share={0} />
              <span class="badges__blank" />
            </li>
          ))}
      </ul>
      {invite && (
        <div class="badges__guest">
          <p class="note">{t("badges.guest")}</p>
          <Button size="sm" onClick={openSignIn}>
            {t("signIn.button")}
          </Button>
        </div>
      )}
    </section>
  );
}

/**
 * The latest badges earned, then the closest ones while there are few, and a
 * dialog with all of them: the earned, then the next one of each kind. With
 * `few`, only that many of the closest ones and a link to the profile. Admin
 * mode shows every one in full color, to look at; the counts stay the
 * player's own.
 */
function OwnBadges({ few }: { few?: number }) {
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
  const closest = [...next].sort((a, b) => near(b) - near(a));
  const latest = useMemo(
    () =>
      few || !levels ? [] : dated({ ...state, levels, today }, all, LATEST),
    [few, all],
  );
  const shown = few
    ? closest.slice(0, few)
    : [...latest, ...closest].slice(0, LATEST);
  const [open, setOpen] = useState(false);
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
          {shown.map((b) => (
            <BadgeItem key={b.badge.id} {...b} full={admin} />
          ))}
        </ul>
      )}
      {!few && levels && (
        <Button
          variant="secondary"
          class="profile__all"
          onClick={() => setOpen(true)}
        >
          {t("badges.showAll")}
        </Button>
      )}
      {open && (
        <Dialog
          title={t("badges.all")}
          class="badges-dialog"
          onClose={() => setOpen(false)}
        >
          <AllBadges
            earned={() => dated({ ...state, levels: levels ?? [], today }, all)}
            next={admin ? all.filter((b) => !earned.includes(b)) : next}
            full={admin}
          />
        </Dialog>
      )}
    </section>
  );
}

type Counted = { badge: Badge; count: number };

/** The badges earned, the latest first, each with its time. */
const dated = (
  state: Parameters<typeof byLatest>[0],
  all: readonly Counted[],
  limit?: number,
) =>
  byLatest(
    state,
    all.filter((b) => b.count >= b.badge.goal).map((b) => b.badge),
    limit,
  ).map(({ badge, at }) => ({ badge, count: badge.goal, at }));

/** What the dialog shows: worked out and drawn once the dialog is there. */
function AllBadges({
  earned,
  next,
  full,
}: {
  earned(): (Counted & { at?: number })[];
  next: readonly Counted[];
  full: boolean;
}) {
  const t = useT();
  const [list, setList] = useState<ReturnType<typeof earned>>();
  useEffect(() => {
    // After the frame that shows the dialog.
    const timer = setTimeout(() => setList(earned()), 50);
    return () => clearTimeout(timer);
  }, []);
  if (!list) {
    return (
      <span class="wait" role="status" aria-label={t("common.loading")}>
        <span class="spinner" />
      </span>
    );
  }
  return (
    <>
      {list.length > 0 && (
        <Group title={t("badges.earned")} n={list.length}>
          {list.map((b) => (
            <BadgeItem key={b.badge.id} {...b} />
          ))}
        </Group>
      )}
      <Group title={t("badges.next")}>
        {next.map((b) => (
          <BadgeItem key={b.badge.id} {...b} full={full} />
        ))}
      </Group>
    </>
  );
}

function Group({
  title,
  n,
  children,
}: {
  title: string;
  n?: number;
  children: ComponentChildren;
}) {
  return (
    <section class="profile__part">
      <h3 class="badges__group">
        {title}
        {n !== undefined && <span class="chip">{n}</span>}
      </h3>
      <ul class="badges">{children}</ul>
    </section>
  );
}

/** "Dec 24", with the year when it is another one. */
function dayOf(at: number, language: Language): string {
  const date = new Date(at);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(language, {
    day: "numeric",
    month: "short",
    year: thisYear ? undefined : "numeric",
  });
}

/**
 * One badge; without a `count` an earned one. `at`: when it was earned.
 * `full`: in color all the same.
 */
export function BadgeItem({
  badge,
  count,
  at,
  full,
}: {
  badge: Badge;
  count?: number;
  at?: number;
  full?: boolean;
}) {
  const t = useT();
  const language = useLanguage();
  const type = badge.type ? clientType(badge.type) : undefined;
  const done = count === undefined || count >= badge.goal;
  return (
    <li class="badges__item" data-earned={done || undefined}>
      <Medal
        shape={type?.medal ?? SHAPES[badge.icon]}
        share={full || count === undefined ? 1 : count / badge.goal}
        number={badge.goal > 1 ? badge.goal : undefined}
      />
      <span class="badges__name">{badgeName(badge, t)}</span>
      {count !== undefined && (
        <span class="badges__count">
          {!done
            ? `${count}/${badge.goal}`
            : at === undefined
              ? t("badges.earned")
              : dayOf(at, language)}
        </span>
      )}
    </li>
  );
}
