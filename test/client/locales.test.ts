import { describe, expect, it } from "vitest";
import {
  dirOf,
  intlTag,
  isLocale,
  LANGUAGES,
  pickLanguage,
} from "../../src/client/locales.ts";

describe("languages", () => {
  it("lists each with a name in the language itself", () => {
    expect(LANGUAGES.map((l) => l.name)).toEqual([
      "English",
      "Tiếng Việt",
      "Bahasa Indonesia",
      "Deutsch",
      "Español",
      "Français",
      "Italiano",
      "Nederlands",
      "Português",
      "Русский",
      "العربية",
      "日本語",
      "한국어",
      "简体中文",
      "繁體中文",
    ]);
  });

  it("has only English and Vietnamese in the code", () => {
    expect(LANGUAGES.map((l) => l.code).filter(isLocale)).toEqual(["en", "vi"]);
  });

  it("reads only Arabic from right to left", () => {
    const codes = LANGUAGES.map((l) => l.code);
    expect(codes.filter((code) => dirOf(code) === "rtl")).toEqual(["ar"]);
  });

  it("asks for the digits 0 to 9 where a language has its own", () => {
    expect(intlTag("ar")).toBe("ar-u-nu-latn");
    expect(new Intl.NumberFormat(intlTag("ar")).format(1234567890)).toMatch(
      /^[\d,.]+$/,
    );
    expect(intlTag("zh-Hant")).toBe("zh-Hant");
  });
});

describe("pickLanguage", () => {
  it("prefers the stored choice, then the browser's language, then English", () => {
    expect(pickLanguage("vi", "en-US")).toBe("vi");
    expect(pickLanguage("zh-Hant", "vi-VN")).toBe("zh-Hant");
    expect(pickLanguage(null, "vi-VN")).toBe("vi");
    expect(pickLanguage("xx", "fr-FR")).toBe("fr");
    expect(pickLanguage(null, "sv-SE")).toBe("en");
  });

  it.each([
    ["zh-TW", "zh-Hant"],
    ["zh-HK", "zh-Hant"],
    ["zh-MO", "zh-Hant"],
    ["zh-Hant", "zh-Hant"],
    ["zh-Hant-HK", "zh-Hant"],
    ["zh", "zh-Hans"],
    ["zh-CN", "zh-Hans"],
    ["zh-SG", "zh-Hans"],
    ["zh-Hans-HK", "zh-Hans"],
    ["pt-BR", "pt"],
    ["pt-PT", "pt"],
    ["es-419", "es"],
    ["de-AT", "de"],
    ["fr-CA", "fr"],
    ["it-CH", "it"],
    ["nl-BE", "nl"],
    ["ru", "ru"],
    ["ja-JP", "ja"],
    ["ko-KR", "ko"],
    ["ar", "ar"],
    ["ar-EG", "ar"],
    ["id-ID", "id"],
    ["in", "id"],
  ])("reaches %s with %s", (browser, language) => {
    expect(pickLanguage(null, browser)).toBe(language);
  });

  it("takes English when the browser names no language", () => {
    for (const none of ["", "C", "en_US"]) {
      expect(pickLanguage(null, none)).toBe("en");
    }
  });
});
