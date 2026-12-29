import {
  LANGUAGES,
  type Language,
  setLanguage,
  useLanguage,
  usePicked,
  useT,
} from "../i18n";
import { intlTag } from "../locales";
import { Menu } from "./Menu";
import { toast } from "./Toast";

/** For a list of languages: the one chosen, and what a click on one does. */
export function useLanguagePick() {
  const t = useT();
  const pick = (code: Language) => {
    setLanguage(code).catch(() => toast(t("common.failed")));
  };
  return { picked: usePicked(), pick };
}

/** A globe button with the current language's code, opening a small list of languages. */
export function LanguageMenu() {
  const t = useT();
  const { picked, pick } = useLanguagePick();
  return (
    <Menu
      icon="globe"
      text={LANGUAGES.find(({ code }) => code === picked)?.short}
      label={t("nav.language")}
      busy={intlTag(picked) !== useLanguage()}
      items={LANGUAGES.map(({ code, name }) => ({
        key: code,
        text: name,
        lang: code,
        checked: code === picked,
        onPick: () => pick(code),
      }))}
    />
  );
}
