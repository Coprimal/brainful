import { useState } from "preact/hooks";
import { addDays, utcDay } from "../../core/day.ts";
import type { DaySolves } from "../../core/economy/daily.ts";
import { STREAK_GOALS, STREAK_STARS } from "../../core/economy/rules.ts";
import type { Streak } from "../../core/economy/streak.ts";
import { addMessages, useLanguage, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { EarnTable } from "../shop/EarnTable";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";

addMessages({
  en: {
    "streak.title": "Day streak",
    "streak.days": "days in a row",
    "streak.day": "day in a row",
    "streak.start": "Solve a level today to start a streak.",
    "streak.keep": "Solve a level today to keep it going.",
    "streak.done": "Done for today. See you tomorrow!",
    "streak.next": "Reach {n} days to earn",
    "streak.reached": "reached",
    "streak.goals": "Each goal gives a badge and its stars, once.",
    "streak.shop": "What stars buy",
    "streak.solved": "played",
    "streak.frozen": "kept by a freeze",
    "streak.missed": "not played",
  },
  vi: {
    "streak.title": "Chuỗi ngày",
    "streak.days": "ngày liên tiếp",
    "streak.day": "ngày liên tiếp",
    "streak.start": "Giải một màn hôm nay để bắt đầu chuỗi.",
    "streak.keep": "Giải một màn hôm nay để giữ chuỗi.",
    "streak.done": "Hôm nay xong rồi. Hẹn bạn ngày mai!",
    "streak.next": "Đạt {n} ngày để nhận",
    "streak.reached": "đã đạt",
    "streak.goals": "Mỗi mốc tặng một huy hiệu và số sao bên dưới, một lần.",
    "streak.shop": "Dùng sao để làm gì",
    "streak.solved": "đã chơi",
    "streak.frozen": "được giữ chuỗi",
    "streak.missed": "không chơi",
  },
});

const COLORS = ["coral", "sun", "mint", "sky"];

/** The streak: the last seven days, and the goals that give stars. */
export function StreakPart({
  streak: { current, best, frozenDays, atRisk },
  days,
}: {
  streak: Streak;
  days: DaySolves;
}) {
  const t = useT();
  const language = useLanguage();
  const [earning, setEarning] = useState(false);
  const today = utcDay(Date.now());
  const format = (weekday: "narrow" | "long") =>
    new Intl.DateTimeFormat(language, { weekday, timeZone: "UTC" });
  const short = format("narrow");
  const long = format("long");
  const next = STREAK_GOALS.find((goal) => goal > best);
  return (
    <section class="profile__part">
      <h2 class="section-title">
        {t("streak.title")}
        <button type="button" class="more" onClick={() => setEarning(true)}>
          <Icon name="star" size={16} filled class="stat__star" />
          {t("earn.title")}
          <Icon name="next" size={14} />
        </button>
      </h2>
      <div class="streak">
        <div class="streak__now" data-off={current === 0 || undefined}>
          <Icon name="flame" size={56} filled class="streak__flame" />
          <p class="streak__count">
            <b>{current}</b> {t(current === 1 ? "streak.day" : "streak.days")}
          </p>
          <p class="streak__say">
            {t(
              current === 0
                ? "streak.start"
                : atRisk
                  ? "streak.keep"
                  : "streak.done",
            )}
            {next && (
              <span class="streak__next">
                {t("streak.next", { n: String(next) })}{" "}
                <Stars n={STREAK_STARS[next]} plus />
              </span>
            )}
          </p>
        </div>
        <ol class="week">
          {Array.from({ length: 7 }, (_, i) => {
            const day = addDays(today, i - 6);
            const date = new Date(day);
            const state = days[day]?.length
              ? "solved"
              : frozenDays.includes(day)
                ? "frozen"
                : "missed";
            return (
              <li
                key={day}
                class="week__day"
                data-state={state}
                data-today={day === today || undefined}
              >
                <span class="week__mark">
                  {state === "solved" && <Icon name="check" size={18} />}
                  {state === "frozen" && <Icon name="snowflake" size={18} />}
                </span>
                <span aria-hidden="true">{short.format(date)}</span>
                <span class="sr-only">
                  {long.format(date)}: {t(`streak.${state}`)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <p class="note">{t("streak.goals")}</p>
      <ol class="goals">
        {STREAK_GOALS.map((goal, i) => (
          <li
            key={goal}
            class={`goals__item goals__item--${COLORS[i % COLORS.length]}`}
            // Its tab lies on the next piece.
            style={{ zIndex: STREAK_GOALS.length - i }}
            data-reached={goal <= best || undefined}
            data-next={goal === next || undefined}
          >
            <Piece />
            <span class="goals__days">{goal}</span>
            <span class="sr-only">
              {t("earn.days", { n: String(goal) })}
              {goal <= best && `, ${t("streak.reached")}`}
            </span>
            <span class="goals__stars">
              {goal <= best && (
                <Icon name="check" size={14} class="stat__check" />
              )}
              <Stars n={STREAK_STARS[goal]} plus />
            </span>
          </li>
        ))}
      </ol>
      {earning && (
        <Dialog
          title={t("earn.title")}
          class="earn-dialog"
          onClose={() => setEarning(false)}
        >
          <EarnTable />
          <a class="btn btn--secondary btn--md" href="/shop">
            {t("streak.shop")}
          </a>
        </Dialog>
      )}
    </section>
  );
}

/** A puzzle piece whose tab reaches into the next one. */
const Piece = () => (
  <svg
    class="goals__piece"
    viewBox="0 0 60 52"
    preserveAspectRatio="none"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M0 0H60V18.500A9 9 0 1 1 60 33.500V52H0Z" />
  </svg>
);
