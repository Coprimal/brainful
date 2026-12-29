import type { LocaleText } from "../core/level.ts";

// The languages of the site. Pure (no DOM).
//
// English and Vietnamese are written in the code, side by side, and always
// complete. Every other language has a folder of its own, lang/<code>/, that
// is loaded only for who reads it (i18n.ts); a text that is not there yet shows
// in English. A new language is an entry here and a folder.

/** The languages in the code. */
export const LOCALES = ["en", "vi"] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * `name` is shown in the language itself, `short` on the button of the menu;
 * `dir` is there when it reads from right to left.
 */
export const LANGUAGES = [
  { code: "en", name: "English", short: "EN" },
  { code: "vi", name: "Tiếng Việt", short: "VI" },
  { code: "id", name: "Bahasa Indonesia", short: "ID" },
  { code: "de", name: "Deutsch", short: "DE" },
  { code: "es", name: "Español", short: "ES" },
  { code: "fr", name: "Français", short: "FR" },
  { code: "it", name: "Italiano", short: "IT" },
  { code: "nl", name: "Nederlands", short: "NL" },
  { code: "pt", name: "Português", short: "PT" },
  { code: "ru", name: "Русский", short: "RU" },
  { code: "ar", name: "العربية", short: "AR", dir: "rtl" },
  { code: "ja", name: "日本語", short: "JA" },
  { code: "ko", name: "한국어", short: "KO" },
  { code: "zh-Hans", name: "简体中文", short: "简" },
  { code: "zh-Hant", name: "繁體中文", short: "繁" },
] as const;
export type Language = (typeof LANGUAGES)[number]["code"];

/** The way a language reads, which the whole page follows but the boards. */
export const dirOf = (language: Language): "ltr" | "rtl" =>
  LANGUAGES.some((l) => l.code === language && "dir" in l) ? "rtl" : "ltr";

/** For `Intl`: the digits are 0 to 9 in Arabic too, in every browser. */
export const intlTag = (language: Language): string =>
  language === "ar" ? "ar-u-nu-latn" : language;

export const isLocale = (value: unknown): value is Locale =>
  LOCALES.includes(value as Locale);

const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some(({ code }) => code === value);

/** A stored choice wins; else the language of the browser, else English. */
export function pickLanguage(stored: unknown, browser: string): Language {
  if (isLanguage(stored)) return stored;
  try {
    // The likely script tells the two Chinese apart: "zh-HK" is zh-Hant-HK.
    const { language, script } = new Intl.Locale(browser).maximize();
    return [language, `${language}-${script}`].find(isLanguage) ?? "en";
  } catch {
    return "en"; // not a language tag
  }
}

/**
 * Where a file of lang/ holds a text; the first address that is there counts.
 * The English is part of every address, so a text that changes in the code
 * shows in English until it is translated again. The long address of a text
 * without a key is for an English one that needs more than one translation.
 */
export const addressesOf = ({ en, vi }: LocaleText, key?: string): string[] =>
  key === undefined ? [`${en}|${vi}`, en] : [`${key}|${en}`];
