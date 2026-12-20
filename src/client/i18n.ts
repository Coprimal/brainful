import { useEffect, useState } from "preact/hooks";

export type Locale = "en" | "vi";
export const LOCALES: readonly Locale[] = ["en", "vi"];

const STORAGE_KEY = "brainful.locale";

const en = {
  "app.name": "Brainful",
  "app.tagline": "Little puzzles for a calm mind",
  "nav.home": "Home",
  "nav.styleguide": "Styleguide",
  "nav.language": "Language",
  "difficulty.easy": "Easy",
  "difficulty.medium": "Medium",
  "difficulty.hard": "Hard",
  timed: "Timed",
  "common.back": "Back",
  "common.undo": "Undo",
  "common.reset": "Reset",
  "common.hint": "Hint",
  "common.close": "Close",
  "common.loading": "Loading",
  "common.notFound": "Not found",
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
};

export type MessageKey = keyof typeof en;

const vi: Record<MessageKey, string> = {
  "app.name": "Brainful",
  "app.tagline": "Những câu đố nhỏ cho tâm trí thư thái",
  "nav.home": "Trang chủ",
  "nav.styleguide": "Hướng dẫn kiểu dáng",
  "nav.language": "Ngôn ngữ",
  "difficulty.easy": "Dễ",
  "difficulty.medium": "Vừa",
  "difficulty.hard": "Khó",
  timed: "Có giờ",
  "common.back": "Quay lại",
  "common.undo": "Hoàn tác",
  "common.reset": "Làm lại",
  "common.hint": "Gợi ý",
  "common.close": "Đóng",
  "common.loading": "Đang tải",
  "common.notFound": "Không tìm thấy",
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
};

const dictionaries: Record<Locale, Record<string, string>> = { en, vi };

/** Adds a type's own strings (from its client folder) to the dictionaries. */
export function addMessages(more: Record<Locale, Record<string, string>>) {
  for (const l of LOCALES) Object.assign(dictionaries[l], more[l]);
}

function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

function initialLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // Storage blocked: fall back to the browser language.
  }
  return navigator.language.toLowerCase().startsWith("vi") ? "vi" : "en";
}

let current = initialLocale();
const listeners = new Set<(locale: Locale) => void>();
document.documentElement.lang = current;

export function setLocale(locale: Locale): void {
  if (locale === current) return;
  current = locale;
  document.documentElement.lang = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  for (const listener of listeners) listener(locale);
}

export function useLocale(): Locale {
  const [locale, setState] = useState(current);
  useEffect(() => {
    listeners.add(setState);
    setState(current);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return locale;
}

export type Translate = (
  key: MessageKey | (string & {}),
  params?: Record<string, string>,
) => string;

/** The translate function for the current locale; re-renders on a switch. */
export function useT(): Translate {
  const dict = dictionaries[useLocale()];
  return (key, params) =>
    (dict[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) =>
      params && Object.hasOwn(params, name) ? params[name] : match,
    );
}
