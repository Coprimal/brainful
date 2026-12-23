import { LOCALE_LIST, setLocale, useLocale, useT } from "../i18n";
import { Menu } from "./Menu";

/** A globe button with the current language's code, opening a small list of languages. */
export function LanguageMenu() {
  const t = useT();
  const locale = useLocale();
  return (
    <Menu
      icon="globe"
      text={locale.toUpperCase()}
      label={t("nav.language")}
      items={LOCALE_LIST.map(({ code, name }) => ({
        key: code,
        text: name,
        lang: code,
        checked: code === locale,
        onPick: () => setLocale(code),
      }))}
    />
  );
}
