import { addMessages, useLocale, useT } from "../i18n";

// What the card on Home shares with the pages of the test: Home is in the first
// bundle, so it does not load strings.ts, which brings a level's texts along.

addMessages({
  en: {
    "iq.name": "IQ test",
    "iq.nextOn": "Next test possible on {date}",
  },
  vi: {
    "iq.name": "Kiểm tra IQ",
    "iq.nextOn": "Bạn có thể làm bài tiếp theo từ ngày {date}",
  },
});

/** "Next test possible on January 4"; the weeks of the test are UTC weeks. */
export function useNextOn() {
  const t = useT();
  const locale = useLocale();
  return (day: string) => {
    const date = new Date(day).toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
    return t("iq.nextOn", { date });
  };
}
