import type { ComponentChildren } from "preact";
import {
  ARCHIVE_PRICE,
  DAILY_FACTOR,
  FREEZE_PRICE,
  MAX_FREEZES,
  NO_HINT_STARS,
  SOLVE_STARS,
  STREAK_STARS,
  THEME_PRICE,
  THEMES,
  type Theme,
  TRIO_STARS,
} from "../../core/economy/rules.ts";
import type { Difficulty } from "../../core/level.ts";
import { streakNow } from "../account/PlayerBar";
import { addMessages, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { BuyButton } from "../shop/BuyButton";
import { game, useGame } from "../store/game.ts";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Icon, type IconName } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import { toast } from "../ui/Toast";
import "../shop/shop.css";
import "../shop/strings.ts";

addMessages({
  en: {
    "shop.title": "Shop",
    "shop.balance": "You have",
    "shop.buy": "Buy",
    "shop.freeze": "Streak freeze",
    "shop.freezeText":
      "Keeps your streak on a day you miss. Used by itself, from tomorrow on.",
    "shop.held": "{n} of {max} held",
    "shop.archive": "Puzzle archive",
    "shop.archiveText": "Every past Puzzle of the Day, for good.",
    "shop.open": "Open",
    "shop.themes": "Board themes",
    "shop.use": "Use",
    "shop.using": "In use",
    "shop.earn": "How to earn stars",
    "shop.earnSolve": "First solve of a level",
    "shop.earnNoHint": "Without hints",
    "shop.earnDaily": "Puzzle of the Day",
    "shop.earnTrio": "All three of the daily trio",
    "shop.earnStreak": "{n}-day streak, once",
  },
  vi: {
    "shop.title": "Cửa hàng",
    "shop.balance": "Bạn đang có",
    "shop.buy": "Mua",
    "shop.freeze": "Giữ chuỗi ngày",
    "shop.freezeText":
      "Giữ nguyên chuỗi khi bạn lỡ một ngày. Tự dùng khi cần, có hiệu lực từ ngày mai.",
    "shop.held": "Đang giữ {n}/{max}",
    "shop.archive": "Kho lưu trữ",
    "shop.archiveText": "Mọi Câu đố trong ngày đã qua, dùng mãi mãi.",
    "shop.open": "Mở",
    "shop.themes": "Chủ đề bàn chơi",
    "shop.use": "Dùng",
    "shop.using": "Đang dùng",
    "shop.earn": "Cách kiếm sao",
    "shop.earnSolve": "Lần đầu giải xong một màn",
    "shop.earnNoHint": "Không dùng gợi ý",
    "shop.earnDaily": "Câu đố trong ngày",
    "shop.earnTrio": "Giải cả bộ ba trong ngày",
    "shop.earnStreak": "Chuỗi {n} ngày, một lần",
  },
});

/** /shop: what stars buy, and how to earn them. */
export function Shop() {
  const t = useT();
  const state = useGame();
  const { freezes } = streakNow(state);
  const owns = (id: string) => state.ledger.some((e) => e.id === id);
  return (
    <section class="page-body shop">
      <TabTitle text={t("shop.title")} />
      <header class="shop__head">
        <h1 class="page-title">{t("shop.title")}</h1>
        <span class="shop__balance">
          {t("shop.balance")}
          <Stars n={state.balance} />
        </span>
      </header>
      <div class="shop__items">
        <Item
          icon="snowflake"
          name={t("shop.freeze")}
          text={t("shop.freezeText")}
          state={t("shop.held", {
            n: String(freezes),
            max: String(MAX_FREEZES),
          })}
        >
          {freezes < MAX_FREEZES && (
            <BuyButton
              item="freeze"
              price={FREEZE_PRICE}
              label={t("shop.buy")}
            />
          )}
        </Item>
        <Item
          icon="calendar"
          name={t("shop.archive")}
          text={t("shop.archiveText")}
        >
          {owns("archive") ? (
            <a class="btn btn--secondary btn--sm" href="/archive">
              {t("shop.open")}
            </a>
          ) : (
            <BuyButton
              item="archive"
              price={ARCHIVE_PRICE}
              label={t("shop.buy")}
            />
          )}
        </Item>
      </div>
      <section class="shop__part">
        <h2 class="section-title">{t("shop.themes")}</h2>
        <div class="shop__themes">
          {[null, ...THEMES].map((theme) => (
            <ThemeCard
              key={theme}
              theme={theme}
              owned={theme === null || owns(`theme:${theme}`)}
              used={state.theme === theme}
            />
          ))}
        </div>
      </section>
      <Earning />
    </section>
  );
}

function Item({
  icon,
  name,
  text,
  state,
  children,
}: {
  icon: IconName;
  name: string;
  text: string;
  state?: string;
  children: ComponentChildren;
}) {
  return (
    <article class="shop__item">
      <span class="shop__icon">
        <Icon name={icon} size={20} />
      </span>
      <div class="shop__text">
        <h2 class="shop__name">
          {name}
          {state && <span class="chip">{state}</span>}
        </h2>
        <p class="note">{text}</p>
      </div>
      {children}
    </article>
  );
}

function ThemeCard({
  theme,
  owned,
  used,
}: {
  theme: Theme | null;
  owned: boolean;
  used: boolean;
}) {
  const t = useT();
  return (
    <article class="shop__theme" data-used={used || undefined}>
      <Preview theme={theme} />
      <h3 class="shop__name">{t(`theme.${theme ?? "default"}`)}</h3>
      {!owned && theme && (
        <BuyButton
          item={`theme:${theme}`}
          price={THEME_PRICE}
          label={t("shop.buy")}
        />
      )}
      {owned && (
        <Button
          variant="secondary"
          size="sm"
          icon={used ? "check" : undefined}
          disabled={used}
          onClick={() =>
            game.setTheme(theme).catch(() => toast(t("common.failed")))
          }
        >
          {t(used ? "shop.using" : "shop.use")}
        </Button>
      )}
    </article>
  );
}

/** A corner of a board in the theme's colors. */
function Preview({ theme }: { theme: Theme | null }) {
  return (
    <svg
      class="shop__preview"
      viewBox="0 0 4 3"
      data-board-theme={theme ?? undefined}
      aria-hidden="true"
    >
      <rect class="shop__cell" width="4" height="3" />
      <path class="shop__fill-1" d="M0 0h1v2h-1z" />
      <path class="shop__fill-2" d="M2 0h2v1h-2z" />
      <path class="shop__fill-3" d="M1 2h2v1h-2z" />
      <path class="shop__lines" d="M1 0v3M2 0v3M3 0v3M0 1h4M0 2h4" />
      <path class="shop__path" d="M.5 2.5v-1h2v-1h1" />
      <circle class="shop__clue" cx=".5" cy="2.5" r=".29" />
      <circle class="shop__clue" cx="3.5" cy=".5" r=".29" />
    </svg>
  );
}

/** Every way to earn, from the game's own rules. */
function Earning() {
  const t = useT();
  return (
    <section class="shop__part">
      <h2 class="section-title">{t("shop.earn")}</h2>
      <dl class="earn">
        <div class="earn__row">
          <dt>{t("shop.earnSolve")}</dt>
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
          <dt>{t("shop.earnNoHint")}</dt>
          <dd>
            <Stars n={NO_HINT_STARS} plus />
          </dd>
        </div>
        <div class="earn__row">
          <dt>{t("shop.earnDaily")}</dt>
          <dd>×{DAILY_FACTOR}</dd>
        </div>
        <div class="earn__row">
          <dt>{t("shop.earnTrio")}</dt>
          <dd>
            <Stars n={TRIO_STARS} plus />
          </dd>
        </div>
        {Object.entries(STREAK_STARS).map(([days, stars]) => (
          <div key={days} class="earn__row">
            <dt>{t("shop.earnStreak", { n: days })}</dt>
            <dd>
              <Stars n={stars} plus />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
