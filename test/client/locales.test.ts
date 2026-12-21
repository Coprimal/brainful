import { describe, expect, it } from "vitest";
import { isLocale, LOCALE_LIST, pickLocale } from "../../src/client/locales.ts";

describe("locales", () => {
  it("lists each locale with a name in its own language", () => {
    expect(LOCALE_LIST.map((l) => l.name)).toEqual(["English", "Tiếng Việt"]);
  });

  it("recognises only listed codes", () => {
    expect(isLocale("vi")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("prefers the stored choice, then the browser language, then English", () => {
    expect(pickLocale("vi", "en-US")).toBe("vi");
    expect(pickLocale(null, "vi-VN")).toBe("vi");
    expect(pickLocale("xx", "fr-FR")).toBe("en");
  });
});
