import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { game, type ShopItem, useGame } from "../store/game.ts";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";

addMessages({
  en: {
    "buy.done": "It is yours!",
    "buy.need": "{n} more stars to go",
    "buy.stars": "Not enough stars.",
    "buy.full": "You hold as many as you can.",
  },
  vi: {
    "buy.done": "Đã mua xong!",
    "buy.need": "Còn thiếu {n} sao",
    "buy.stars": "Chưa đủ sao.",
    "buy.full": "Bạn đang giữ tối đa rồi.",
  },
});

/** Buys an item at once; without the stars for it, says how many are missing. */
export function BuyButton({
  item,
  price,
  label,
}: {
  item: ShopItem;
  price: number;
  label: ComponentChildren;
}) {
  const t = useT();
  const { balance } = useGame();
  const [busy, setBusy] = useState(false);
  const missing = price - balance;
  const buy = async () => {
    setBusy(true);
    const result = await game.buy(item);
    setBusy(false);
    if (result.ok) return toast(t("buy.done"));
    const { reason } = result;
    const known = reason === "stars" || reason === "full";
    toast(t(known ? `buy.${reason}` : "common.failed"));
  };
  return (
    <span class="buy">
      <Button size="sm" disabled={busy || missing > 0} onClick={buy}>
        {label}
        <Stars n={price} />
      </Button>
      {missing > 0 && (
        <span class="note">{t("buy.need", { n: String(missing) })}</span>
      )}
    </span>
  );
}
