// The supported locales. Pure (no DOM): adding a language is one entry here
// plus its dictionary in i18n.ts. `name` is shown in the language itself.
export const LOCALE_LIST = [
  { code: "en", name: "English" },
  { code: "vi", name: "Tiếng Việt" },
] as const;

export type Locale = (typeof LOCALE_LIST)[number]["code"];
export const LOCALES: readonly Locale[] = LOCALE_LIST.map((l) => l.code);
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** A stored choice wins; else the first locale matching the browser language. */
export function pickLocale(stored: unknown, browserLanguage: string): Locale {
  if (isLocale(stored)) return stored;
  const lang = browserLanguage.toLowerCase();
  const match = LOCALES.find(
    (code) => lang === code || lang.startsWith(`${code}-`),
  );
  return match ?? DEFAULT_LOCALE;
}
