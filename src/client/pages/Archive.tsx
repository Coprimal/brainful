import { useLocation } from "preact-iso";
import {
  addDays,
  isDay,
  monthStart,
  utcDay,
  weekStart,
} from "../../core/day.ts";
import { puzzleOfDay } from "../../core/economy/daily.ts";
import { ARCHIVE_PRICE } from "../../core/economy/rules.ts";
import type { LevelEntry } from "../../core/level.ts";
import { useAdmin } from "../admin.ts";
import { addMessages, useLanguage, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { useLevels } from "../level/useLevels.ts";
import { BuyButton } from "../shop/BuyButton";
import { useGame } from "../store/game.ts";
import { clientType } from "../types/registry.ts";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import "../daily/daily.css";

addMessages({
  en: {
    "archive.title": "Past puzzles",
    "archive.back": "Daily puzzles",
    "archive.lockedTitle": "Open the archive",
    "archive.lockedText":
      "Play every past Puzzle of the Day, at double stars the first time you solve each one. Open it once, keep it for good.",
    "archive.open": "Open",
    "archive.prev": "Previous month",
    "archive.next": "Next month",
    "archive.solved": "solved",
    "archive.today": "today",
    "archive.count": "{solved} of {total} solved this month",
    "archive.empty": "Nothing here yet: today's puzzle joins tomorrow.",
  },
  vi: {
    "archive.title": "Câu đố các ngày trước",
    "archive.back": "Câu đố hằng ngày",
    "archive.lockedTitle": "Mở kho lưu trữ",
    "archive.lockedText":
      "Chơi lại mọi Câu đố trong ngày đã qua, vẫn được nhân đôi sao ở lần giải đầu của mỗi câu. Mở một lần, dùng mãi mãi.",
    "archive.open": "Mở",
    "archive.prev": "Tháng trước",
    "archive.next": "Tháng sau",
    "archive.solved": "đã giải",
    "archive.today": "hôm nay",
    "archive.count": "Đã giải {solved} trên {total} câu trong tháng",
    "archive.empty": "Chưa có gì ở đây: câu đố hôm nay sẽ vào kho ngày mai.",
  },
});

/** /archive: a calendar of the past Puzzles of the Day, ?month=YYYY-MM. */
export function Archive() {
  const t = useT();
  const { levels, failed, retry } = useLevels();
  const { ledger } = useGame();
  const admin = useAdmin();
  const open = admin || ledger.some((e) => e.id === "archive");
  return (
    <section class="page-body daily">
      <a class="back" href="/daily">
        <Icon name="back" size={16} />
        {t("archive.back")}
      </a>
      <TabTitle text={t("archive.title")} />
      <h1 class="page-title">{t("archive.title")}</h1>
      {!open && (
        <div class="archive__lock">
          <h2 class="section-title">{t("archive.lockedTitle")}</h2>
          <p>{t("archive.lockedText")}</p>
          <BuyButton
            item="archive"
            price={ARCHIVE_PRICE}
            label={t("archive.open")}
          />
        </div>
      )}
      {failed && <LoadFailed onRetry={retry} />}
      {!failed && !levels && (
        <div class="skel calendar--wait" aria-busy="true" />
      )}
      {levels && (
        <div inert={!open} class="archive__month">
          <Month levels={levels} />
        </div>
      )}
    </section>
  );
}

function Month({ levels }: { levels: readonly LevelEntry[] }) {
  const t = useT();
  const language = useLanguage();
  const { month } = useLocation().query;
  const { solves } = useGame();
  const today = utcDay(Date.now());
  const [first] = [today, ...levels.map((l) => l.added)].sort();
  const asked = `${month}-01`;
  const start =
    isDay(asked) && asked >= monthStart(first) && asked <= today
      ? asked
      : monthStart(today);
  const next = monthStart(addDays(start, 31));

  const days = [];
  for (let day = start; day < next; day = addDays(day, 1)) {
    const level = day >= first && day < today ? puzzleOfDay(levels, day) : null;
    // Solved on any day: its stars are earned, whichever day it was.
    const done = level !== null && Object.hasOwn(solves, level.id);
    days.push({ day, level, done });
  }
  const past = days.filter((d) => d.level);
  // Empty cells before the 1st: the week starts on Monday.
  const before =
    (Date.parse(start) - Date.parse(weekStart(start))) / 86_400_000;
  const format = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(language, {
      ...options,
      timeZone: "UTC",
    });
    return (day: string) => f.format(new Date(day));
  };
  const weekday = format({ weekday: "narrow" });
  const long = format({ day: "numeric", month: "long", year: "numeric" });
  const link = (to: string, on: boolean, icon: "back" | "next", key: string) =>
    on ? (
      <a
        class="btn btn--icon btn--ghost btn--sm"
        href={`/archive?month=${to.slice(0, 7)}`}
        aria-label={t(key)}
      >
        <Icon name={icon} size={16} />
      </a>
    ) : (
      <span class="calendar__nolink" />
    );

  return (
    <>
      <div class="calendar__head">
        {link(
          monthStart(addDays(start, -1)),
          start > monthStart(first),
          "back",
          "archive.prev",
        )}
        <h2 class="section-title">
          {format({ month: "long", year: "numeric" })(start)}
        </h2>
        {link(next, next <= today, "next", "archive.next")}
      </div>
      <div class="calendar">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(weekStart(start), i);
          return (
            <span key={day} class="calendar__weekday" aria-hidden="true">
              {weekday(day)}
            </span>
          );
        })}
        {days.map(({ day, level, done }, i) => {
          const at = i === 0 ? { gridColumnStart: before + 1 } : undefined;
          const number = Number(day.slice(8));
          if (day === today) {
            return (
              <a
                key={day}
                class="calendar__day is-today"
                style={at}
                href="/daily"
                aria-label={`${long(day)}, ${t("archive.today")}`}
              >
                {number}
              </a>
            );
          }
          if (!level) {
            return (
              <span key={day} class="calendar__day" style={at}>
                {number}
              </span>
            );
          }
          const type = clientType(level.type);
          return (
            <a
              key={day}
              class="calendar__day is-past"
              data-done={done || undefined}
              style={{ ...at, "--card-accent": type?.accent }}
              href={`/play/${level.id}?play=1&day=${day}`}
              aria-label={[
                long(day),
                type && t(type.name),
                ...(done ? [t("archive.solved")] : []),
              ].join(", ")}
            >
              {number}
              <Icon
                name={done ? "check" : (type?.icon ?? "calendar")}
                size={16}
              />
            </a>
          );
        })}
      </div>
      <p class="note">
        {past.length > 0
          ? t("archive.count", {
              solved: String(past.filter((d) => d.done).length),
              total: String(past.length),
            })
          : t("archive.empty")}
      </p>
    </>
  );
}
