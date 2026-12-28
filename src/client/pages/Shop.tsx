import type { ComponentChildren } from "preact";
import {
  ARCHIVE_PRICE,
  FREEZE_PRICE,
  MAX_FREEZES,
  THEME_PRICE,
  THEMES,
  type Theme,
  TYPE_PRICE,
  TYPE_PRICES,
} from "../../core/economy/rules.ts";
import { streakNow } from "../account/PlayerBar";
import { addMessages, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { BuyButton } from "../shop/BuyButton";
import { EarnTable } from "../shop/EarnTable";
import { TypeOffer } from "../shop/TypeOffer";
import { game, useGame } from "../store/game.ts";
import { clientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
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
    "shop.types": "New puzzle types",
    "shop.noTypes": "Nothing here yet",
    "shop.noTypesText":
      "New kinds of puzzles come here first. Each one takes {n} stars, once, and is yours for good.",
    "shop.themes": "Board themes",
    "shop.use": "Use",
    "shop.using": "In use",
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
    "shop.types": "Loại trò chơi mới",
    "shop.noTypes": "Chưa có loại nào mới",
    "shop.noTypesText":
      "Các loại trò chơi mới sẽ có ở đây trước tiên. Mỗi loại giá {n} sao, mua một lần, dùng mãi mãi.",
    "shop.themes": "Chủ đề bàn chơi",
    "shop.use": "Dùng",
    "shop.using": "Đang dùng",
  },
});

/** /shop: what stars buy, and how to earn them. */
export function Shop() {
  const t = useT();
  const state = useGame();
  const { freezes } = streakNow(state);
  const newTypes = Object.keys(TYPE_PRICES).flatMap((type) => {
    const client = clientType(type);
    return client ? [[type, client] as const] : [];
  });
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
        <h2 class="section-title">{t("shop.types")}</h2>
        {newTypes.map(([type, client]) => (
          <TypeOffer key={type} type={type} client={client} />
        ))}
        {newTypes.length === 0 && (
          <div class="shop__item shop__item--none">
            <span class="shop__icon">
              <Icon name="blocks" size={20} />
            </span>
            <div class="shop__text">
              <h3 class="shop__name">{t("shop.noTypes")}</h3>
              <p class="note">
                {t("shop.noTypesText", { n: String(TYPE_PRICE) })}
              </p>
            </div>
          </div>
        )}
      </section>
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
      <section class="shop__part">
        <h2 class="section-title">{t("earn.title")}</h2>
        <EarnTable />
      </section>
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
