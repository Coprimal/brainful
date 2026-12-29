import {
  DAILY_FACTOR,
  NO_HINT_STARS,
  SOLVE_STARS,
  STREAK_GOALS,
  STREAK_STARS,
  TRIO_STARS,
} from "../../core/economy/rules.ts";
import type { Difficulty } from "../../core/level.ts";
import { addMessages, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { DifficultyChip } from "../ui/Chip";
import "./earn.css";

addMessages({
  en: {
    "earn.title": "How to earn stars",
    "earn.solve": "First solve of a level",
    "earn.noHint": "Without hints",
    "earn.daily": "Puzzle of the Day",
    "earn.trio": "All three of the daily trio",
    "earn.streak": "Days played in a row, each goal once",
    "earn.days": "{n} days",
  },
  vi: {
    "earn.title": "Cách kiếm sao",
    "earn.solve": "Lần đầu giải xong một màn",
    "earn.noHint": "Không dùng gợi ý",
    "earn.daily": "Câu đố trong ngày",
    "earn.trio": "Giải cả bộ ba trong ngày",
    "earn.streak": "Chơi nhiều ngày liên tiếp, mỗi mốc một lần",
    "earn.days": "{n} ngày",
  },
});

/** Every way to earn, from the game's own rules. */
export function EarnTable() {
  const t = useT();
  return (
    <dl class="earn">
      <div class="earn__row">
        <dt>{t("earn.solve")}</dt>
        <dd>
          {(Object.keys(SOLVE_STARS) as Difficulty[]).map((d) => (
            <span key={d} class="earn__level">
              <DifficultyChip difficulty={d} />
              <Stars n={SOLVE_STARS[d]} plus />
            </span>
          ))}
        </dd>
      </div>
      <div class="earn__row">
        <dt>{t("earn.noHint")}</dt>
        <dd>
          <Stars n={NO_HINT_STARS} plus />
        </dd>
      </div>
      <div class="earn__row">
        <dt>{t("earn.daily")}</dt>
        <dd>
          <bdi>×{DAILY_FACTOR}</bdi>
        </dd>
      </div>
      <div class="earn__row">
        <dt>{t("earn.trio")}</dt>
        <dd>
          <Stars n={TRIO_STARS} plus />
        </dd>
      </div>
      <div class="earn__row">
        <dt>{t("earn.streak")}</dt>
        <dd class="earn__goals">
          {STREAK_GOALS.map((days) => (
            <span key={days} class="earn__goal">
              {t("earn.days", { n: String(days) })}
              <Stars n={STREAK_STARS[days]} plus />
            </span>
          ))}
        </dd>
      </div>
    </dl>
  );
}
