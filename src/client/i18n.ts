import { useEffect, useState } from "preact/hooks";
import type { LocaleText } from "../core/level.ts";
import {
  addressesOf,
  dirOf,
  intlTag,
  isLocale,
  LANGUAGES,
  type Language,
  LOCALES,
  type Locale,
  pickLanguage,
} from "./locales";
import { readText, storeKey, writeText } from "./store/storage.ts";

export { LANGUAGES, type Language, type Locale };

const KEY = storeKey("locale");

/** The messages in the code, by key. */
const messages: Record<Locale, Record<string, string>> = { en: {}, vi: {} };

/** Adds the strings of a page or a puzzle type to the messages. */
export function addMessages(more: Record<Locale, Record<string, string>>) {
  for (const l of LOCALES) Object.assign(messages[l], more[l]);
}

addMessages({
  en: {
    "nav.home": "Home",
    "nav.language": "Language",
    "difficulty.easy": "Easy",
    "difficulty.medium": "Medium",
    "difficulty.hard": "Hard",
    "difficulty.superhard": "Super hard",
    timed: "Timed",
    threeD: "3D puzzle",
    "level.no": "Level {n}",
    "common.back": "Back",
    "common.undo": "Undo",
    "common.reset": "Reset",
    "common.hint": "Hint",
    "common.close": "Close",
    "common.cancel": "Cancel",
    "common.loading": "Loading",
    "common.notFound": "Not found",
    "common.failed": "That did not work. Please try again.",
    "styleguide.palette": "Palette",
    "styleguide.type": "Type",
    "styleguide.buttons": "Buttons",
    "styleguide.icons": "Icons",
    "styleguide.chips": "Chips",
    "styleguide.toast": "Toast",
    "styleguide.modal": "Modal",
    "styleguide.motion": "Motion",
    "styleguide.boardThemes": "Board themes",
    "styleguide.reducedMotion":
      "Reduced motion is on: animations are shortened or off.",
  },
  vi: {
    "nav.home": "Trang chủ",
    "nav.language": "Ngôn ngữ",
    "difficulty.easy": "Dễ",
    "difficulty.medium": "Vừa",
    "difficulty.hard": "Khó",
    "difficulty.superhard": "Siêu khó",
    timed: "Có giờ",
    threeD: "Câu đố 3D",
    "level.no": "Màn {n}",
    "common.back": "Quay lại",
    "common.undo": "Hoàn tác",
    "common.reset": "Làm lại",
    "common.hint": "Gợi ý",
    "common.close": "Đóng",
    "common.cancel": "Hủy",
    "common.loading": "Đang tải",
    "common.notFound": "Không tìm thấy",
    "common.failed": "Chưa thực hiện được. Bạn thử lại nhé.",
    "styleguide.palette": "Bảng màu",
    "styleguide.type": "Chữ",
    "styleguide.buttons": "Nút",
    "styleguide.icons": "Biểu tượng",
    "styleguide.chips": "Nhãn",
    "styleguide.toast": "Thông báo",
    "styleguide.modal": "Hộp thoại",
    "styleguide.motion": "Chuyển động",
    "styleguide.boardThemes": "Chủ đề bàn chơi",
    "styleguide.reducedMotion":
      "Đã bật giảm chuyển động: hiệu ứng được rút ngắn hoặc tắt.",
  },
});

/** Translations by address (`addressesOf`). */
type Words = Record<string, string>;
/** The files of a language by name, "./site.json": a small chunk each. */
type Files = Readonly<Record<string, () => Promise<Words>>>;

/** The languages with files; no more than their list is loaded at first. */
const folders = import.meta.glob<Files>("../../lang/*/index.ts", {
  import: "default",
});

/** The files needed so far. These two hold all that is outside the types. */
const parts = new Set(["names", "site"]);

/** Of a file that is not there yet every text shows in English. */
async function load(language: Language, names: Iterable<string>) {
  const files = await folders[`../../lang/${language}/index.ts`]?.();
  const found = [...names].map((name) => files?.[`./${name}.json`]?.());
  return Object.assign({}, ...(await Promise.all(found))) as Words;
}

type Shown = { language: Language; words: Words };

/** What the page speaks: another object after each switch. */
let shown: Shown = { language: "en", words: {} };
/** What the player chose, which shows once its words are here. */
let picked: Language = "en";
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

/** At once for English and Vietnamese; rejects when the words don't come. */
async function show(language: Language): Promise<void> {
  picked = language;
  tell();
  let words: Words = {};
  if (!isLocale(language)) {
    try {
      let known: number;
      do {
        known = parts.size;
        words = await load(language, parts);
      } while (known < parts.size); // a puzzle was opened meanwhile
    } catch (e) {
      if (picked === language) picked = shown.language;
      tell();
      throw e;
    }
    if (picked !== language) return; // another one was chosen meanwhile
  }
  shown = { language, words };
  document.documentElement.lang = language;
  document.documentElement.dir = dirOf(language);
  tell();
}

/** The first render waits this long for the words, then it is in English. */
const WAIT_MS = 2000;

/** Once, before the first render: the stored language, else the browser's. */
export function startLanguage(): Promise<unknown> {
  return Promise.race([
    show(pickLanguage(readText(KEY), navigator.language)).catch(() => {}),
    new Promise((done) => setTimeout(done, WAIT_MS)),
  ]);
}

/** The player's choice; rejects when its words can't be loaded. */
export async function setLanguage(language: Language): Promise<void> {
  await show(language);
  if (shown.language === language) writeText(KEY, language);
}

/** Loads the words of a puzzle type, which come with its board and guide. */
export async function needWords(type: string): Promise<void> {
  parts.add(type);
  const { language } = shown;
  if (isLocale(language)) return;
  // Without them it is in English and can be played all the same.
  const more = await load(language, [type]).catch(() => ({}));
  if (shown.language !== language) return; // `show` has them for the new one
  shown = { language, words: { ...shown.words, ...more } };
  tell();
}

function useNow<T>(read: () => T): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const update = () => setValue(read);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return value;
}

/** The page's language, for `Intl`: dates, numbers and the alphabet. */
export const useLanguage = (): string => intlTag(useNow(() => shown).language);

/** The language chosen, from the click on: for a list to choose from. */
export const usePicked = (): Language => useNow(() => picked);

/**
 * For a page only in English and Vietnamese, such as the admin's, which shows
 * `text[locale]`. Everywhere else it is `t(text)`, in every language.
 */
export function useLocale(): Locale {
  const language = useLanguage();
  return isLocale(language) ? language : "en";
}

/** Takes the key of a message or a text, and what goes in its `{places}`. */
export type Translate = (
  text: string | LocaleText,
  params?: Readonly<Record<string, string | number>>,
) => string;

// Unicode's marks around a run of text with a direction of its own, which
// nobody sees: LTR, RTL, or the one of its first letter (AUTO).
const [LTR, RTL, AUTO, END] = ["\u2066", "\u2067", "\u2068", "\u2069"];

/** Without the marks: for a text that leaves the page, to be stored or sent. */
export const plain = (text: string): string =>
  text.replace(/[\u2066-\u2069]/g, "");

/**
 * What is copied from a page goes without the marks too: a field for a name
 * refuses them. The browser copies all else on its own, also from a field.
 */
export function copyPlain(e: ClipboardEvent): void {
  // Firefox may name a text node, which has no `closest`
  if ((e.target as Partial<Element>).closest?.("input, textarea")) return;
  const selected = String(getSelection());
  const text = plain(selected);
  if (text === selected || !e.clipboardData) return;
  e.clipboardData.setData("text/plain", text);
  e.preventDefault();
}

/** A number with its signs, as a board has them: "#2", "5+", "87%", "2 × 3". */
const NUMBER =
  /(?:(^|[^\p{L}\d])([#+×−-]))?(\d+(?:[.,:]\d+)*(?: ?[+×/–−-] ?\d+(?:[.,:]\d+)*)*[%°+]?)/gu;

/**
 * Each line of a text as a run of its own direction, for a language that reads
 * from right to left. So a text still in English keeps its full stop at its
 * end, and one in Arabic reads right on a board too, which stays left to right.
 */
const asRuns = (text: string, dir: string): string =>
  text
    .replace(NUMBER, (all, before = "", sign = "", number: string) =>
      sign || /\D/.test(number) ? `${before}${LTR}${sign}${number}${END}` : all,
    )
    .replace(/.+/g, (line) => `${dir}${line}${END}`);

/** English where there is no translation; a key only when nobody added it. */
export const translator =
  ({ language, words }: Shown): Translate =>
  (text, params) => {
    const isKey = typeof text === "string";
    const en = isKey ? (messages.en[text] ?? text) : text.en;
    const vi = isKey ? (messages.vi[text] ?? en) : text.vi;
    const said = isLocale(language)
      ? { en, vi }[language]
      : addressesOf({ en, vi }, isKey ? text : undefined)
          .map((address) => words[address])
          .find(Boolean);
    const isRtl = dirOf(language) === "rtl";
    const filled = (said ?? en).replace(/\{(\w+)\}/g, (match, name: string) => {
      if (!params || !Object.hasOwn(params, name)) return match;
      const value = String(params[name]);
      // A name, such as a player's: one from here has its marks already.
      return isRtl && /\p{L}/u.test(value) && plain(value) === value
        ? `${AUTO}${value}${END}`
        : value;
    });
    return isRtl ? asRuns(filled, said ? RTL : LTR) : filled;
  };

/** The translate function of the page's language; re-renders on a switch. */
export function useT(): Translate {
  return translator(useNow(() => shown));
}

/** Outside components: in the language of this moment. */
export const translate: Translate = (text, params) =>
  translator(shown)(text, params);
