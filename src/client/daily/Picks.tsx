import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { monthStart, utcDay, weekStart } from "../../core/day.ts";
import {
  type DaySolves,
  lookOfDay,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../core/economy/daily.ts";
import { DAILY_FACTOR, TRIO_STARS } from "../../core/economy/rules.ts";
import type { LevelEntry } from "../../core/level.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { levelCode } from "../level/code.ts";
import { Stars } from "../level/Hints";
import { BLIND } from "../level/verdict.ts";
import { useGame } from "../store/game.ts";
import { clientType } from "../types/registry.ts";
import { DifficultyChip, ThreeDChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import "./daily.css";

addMessages({
  en: {
    "daily.day": "Puzzle of the Day",
    "daily.week": "Puzzle of the Week",
    "daily.month": "Puzzle of the Month",
    "daily.trio": "Daily trio",
    "daily.trioText": "Solve all three today",
    "daily.double": "×{n} stars",
    "daily.play": "Play",
    "daily.view": "View",
    "daily.done": "Solved",
    "daily.badge": "Badge",
    "daily.none": "No puzzle yet.",
    "daily.next": "New puzzles in {time}",
    "daily.hours": "{n} h",
    "daily.minutes": "{n} min",
  },
  vi: {
    "daily.day": "Câu đố trong ngày",
    "daily.week": "Câu đố trong tuần",
    "daily.month": "Câu đố trong tháng",
    "daily.trio": "Bộ ba trong ngày",
    "daily.trioText": "Giải cả ba trong hôm nay",
    "daily.double": "Sao ×{n}",
    "daily.play": "Chơi",
    "daily.view": "Xem lại",
    "daily.done": "Đã giải",
    "daily.badge": "Huy hiệu",
    "daily.none": "Chưa có câu đố.",
    "daily.next": "Câu đố mới sau {time}",
    "daily.hours": "{n} giờ",
    "daily.minutes": "{n} phút",
  },
});

type Levels = readonly LevelEntry[] | undefined;

/** The time, brought up to date: a tab left open gets the next day's picks. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return now;
}
const useToday = () => utcDay(useNow());

/** Whether the level was solved on `from` or later. */
const solvedSince = (daySolves: DaySolves, from: string, id: string) =>
  Object.entries(daySolves).some(
    ([day, ids]) => day >= from && ids.includes(id),
  );

/** Solved only before this period: it opens to be played again. */
function usePlayHref() {
  const { solves } = useGame();
  return (id: string, done: boolean) =>
    `/play/${id}${!done && Object.hasOwn(solves, id) ? "?play=1" : ""}`;
}

/** The time left until the next UTC day, when every pick changes. */
export function NextDay() {
  const t = useT();
  const minutes = Math.ceil((86_400_000 - (useNow() % 86_400_000)) / 60_000);
  const time =
    minutes > 90
      ? t("daily.hours", { n: String(Math.round(minutes / 60)) })
      : t("daily.minutes", { n: String(minutes) });
  return (
    <span class="daily__next">
      <Icon name="clock" size={14} />
      {t("daily.next", { time })}
    </span>
  );
}

/** Today's puzzle, large; a shape of the same size until the levels load. */
export function DayCard({ levels }: { levels: Levels }) {
  const t = useT();
  const locale = useLocale();
  const { daySolves, solves } = useGame();
  const today = useToday();
  const playHref = usePlayHref();
  if (!levels) return <div class="skel day day--wait" aria-busy="true" />;
  const level = puzzleOfDay(levels, today);
  if (!level) return <p class="note">{t("daily.none")}</p>;
  const type = clientType(level.type);
  const Art = type?.art;
  const done = solvedSince(daySolves, today, level.id);
  return (
    <a
      class="day"
      href={playHref(level.id, done)}
      data-done={done || undefined}
      style={{ "--today": `var(--today-${lookOfDay(today)})` }}
    >
      <span class="day__art">{Art && <Art size={72} />}</span>
      <span class="day__text">
        <span class="day__label">{t("daily.day")}</span>
        <span class="day__name">
          {type?.name[locale]} <span class="day__no">{levelCode(level)}</span>
        </span>
        <span class="day__chips">
          <DifficultyChip difficulty={level.difficulty} />
          {type?.is3d && <ThreeDChip />}
          {!Object.hasOwn(solves, level.id) && (
            <span class="chip day__double">
              {t("daily.double", { n: String(DAILY_FACTOR) })}
            </span>
          )}
        </span>
      </span>
      <span class="day__go">
        {done && (
          <span class="day__done">
            <Icon name="check" size={14} />
            {t("daily.done")}
          </span>
        )}
        <span class="day__play">
          {t(done ? "daily.view" : "daily.play")}
          <Icon name="next" size={14} />
        </span>
      </span>
    </a>
  );
}

/** One level as a small link: its type, number and a label above. */
export function Pick({
  level,
  label,
  done,
}: {
  level: LevelEntry;
  label: ComponentChildren;
  done: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const playHref = usePlayHref();
  const type = clientType(level.type);
  const Art = type?.art;
  return (
    <a
      class="pick"
      href={playHref(level.id, done)}
      data-done={done || undefined}
      style={type ? { "--card-accent": type.accent } : undefined}
    >
      <span class="pick__art">
        {Art && <Art size={40} />}
        {type?.is3d && <ThreeDChip corner />}
      </span>
      <span class="pick__text">
        <span class="pick__label">{label}</span>
        <span class="pick__name">
          {type?.name[locale]} <span class="day__no">{levelCode(level)}</span>
        </span>
      </span>
      {done ? (
        <span class="pick__done">
          <Icon name="check" size={14} title={t("daily.done")} />
        </span>
      ) : (
        <Icon name="next" size={16} class="pick__go" />
      )}
    </a>
  );
}

export const PicksWaiting = ({ count }: { count: number }) => (
  <div class="picks" aria-busy="true">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} class="skel pick pick--wait" />
    ))}
  </div>
);

/** The day's three levels and the bonus for all of them. */
export function Trio({ levels }: { levels: Levels }) {
  const t = useT();
  const { daySolves } = useGame();
  const today = useToday();
  const three = levels && trio(levels, today);
  const solved = three?.filter((l) =>
    solvedSince(daySolves, today, l.id),
  ).length;
  return (
    <section class="daily__part">
      <h2 class="section-title">
        {t("daily.trio")}
        {three && (
          <span class="chip">
            {solved}/{three.length}
          </span>
        )}
      </h2>
      <p class="note daily__bonus">
        {t("daily.trioText")}
        <Stars n={TRIO_STARS} plus />
      </p>
      {!three && <PicksWaiting count={3} />}
      {three && (
        <div class="picks">
          {three.map((level) => (
            <Pick
              key={level.id}
              level={level}
              label={!BLIND && t(`difficulty.${level.difficulty}`)}
              done={solvedSince(daySolves, today, level.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** The week's and the month's puzzle; each gives a badge. */
export function LongPicks({ levels }: { levels: Levels }) {
  const t = useT();
  const { daySolves } = useGame();
  const day = useToday();
  if (!levels) return <PicksWaiting count={2} />;
  const picks = [
    ["daily.week", puzzleOfWeek(levels, day), weekStart(day)],
    ["daily.month", puzzleOfMonth(levels, day), monthStart(day)],
  ] as const;
  return (
    <div class="picks picks--two">
      {picks.map(
        ([label, level, from]) =>
          level && (
            <Pick
              key={label}
              level={level}
              label={
                <>
                  {t(label)}
                  <span class="pick__badge">
                    <Icon name="badge" size={12} />
                    {t("daily.badge")}
                  </span>
                </>
              }
              done={solvedSince(daySolves, from, level.id)}
            />
          ),
      )}
    </div>
  );
}
