import { hasType } from "../../core/economy/ledger.ts";
import { typePrice } from "../../core/economy/rules.ts";
import { openSignIn } from "../account/SignIn";
import { useAdmin } from "../admin.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { useGame, useMe } from "../store/game.ts";
import type { ClientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { TabTitle } from "../ui/TabTitle";
import { BuyButton } from "./BuyButton";
import "./shop.css";

addMessages({
  en: {
    "type.locked": "Unlock this puzzle type",
    "type.text": "All its levels, for good.",
    "type.guest":
      "{n} stars for all its levels, for good. Sign in to buy it: your progress comes along.",
    "type.unlock": "Unlock",
    "type.open": "Open",
  },
  vi: {
    "type.locked": "Mở khoá loại trò này",
    "type.text": "Chơi mọi màn của loại này, dùng mãi mãi.",
    "type.guest":
      "{n} sao để chơi mọi màn của loại này, dùng mãi mãi. Hãy đăng nhập để mua: tiến độ của bạn sẽ đi theo.",
    "type.unlock": "Mở khoá",
    "type.open": "Mở",
  },
});

/**
 * Whether the player still has to buy the type. The admin looks at every type,
 * but the server saves no solve of one that the player has not bought.
 */
export function useTypeLocked(): (type: string) => boolean {
  const admin = useAdmin();
  const { ledger } = useGame();
  return (type) => !admin && !hasType(ledger, type);
}

/** A puzzle type on sale: buys it, or opens it once it is bought. */
export function TypeOffer({
  type,
  client: { name, accent, art: Art },
}: {
  type: string;
  client: ClientType;
}) {
  const t = useT();
  const locale = useLocale();
  const me = useMe();
  const { ledger } = useGame();
  const price = typePrice(type) ?? 0;
  const owned = hasType(ledger, type);
  return (
    <article class="shop__item">
      <span class="lcard__art" style={{ "--card-accent": accent }}>
        <Art size={48} />
      </span>
      <div class="shop__text">
        <h2 class="shop__name">{name[locale]}</h2>
        <p class="note">
          {t(me || owned ? "type.text" : "type.guest", { n: String(price) })}
        </p>
      </div>
      {owned ? (
        <a class="btn btn--secondary btn--sm" href={`/type/${type}`}>
          {t("type.open")}
        </a>
      ) : me ? (
        <BuyButton
          item={`type:${type}`}
          price={price}
          label={t("type.unlock")}
        />
      ) : (
        <Button size="sm" onClick={openSignIn}>
          {t("signIn.button")}
        </Button>
      )}
    </article>
  );
}

/** In place of a type's page or level while the type is locked. */
export function LockedType(props: { type: string; client: ClientType }) {
  const t = useT();
  return (
    <section class="page-body">
      <TabTitle text={t("type.locked")} />
      <h1 class="page-title">{t("type.locked")}</h1>
      <TypeOffer {...props} />
      <a class="back" href="/">
        {t("nav.home")}
      </a>
    </section>
  );
}
