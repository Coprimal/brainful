import { describe, expect, it, vi } from "vitest";
import {
  addMessages,
  setLanguage,
  translate,
  translator,
} from "../../src/client/i18n.ts";

// The page is told its language; Node has none.
const page = { lang: "" };
vi.stubGlobal("document", { documentElement: page });

addMessages({
  en: { "test.left": "{n} left", "test.new": "New" },
  vi: { "test.left": "Còn {n}", "test.new": "Mới" },
});

// Words of its own, so that no translation in lang/ can break this.
const t = translator({
  language: "de",
  words: {
    "test.left|{n} left": "Noch {n}",
    "test.new|Fresh": "Frisch",
    Turn: "Drehen",
    "Turn|Lượt": "Zug",
  },
});

describe("a language with files of its own", () => {
  it("says its own words, with what goes in their places", () => {
    expect(t("test.left", { n: 3 })).toBe("Noch 3");
    expect(t({ en: "Turn", vi: "Xoay" })).toBe("Drehen");
  });

  it("tells two meanings of the same English apart by the Vietnamese", () => {
    expect(t({ en: "Turn", vi: "Lượt" })).toBe("Zug");
  });

  it("shows the English of a text that is new or changed", () => {
    expect(t({ en: "{n} stars", vi: "{n} sao" }, { n: 2 })).toBe("2 stars");
    expect(t("test.new")).toBe("New");
  });

  it("keeps what the page says until the new words are here", async () => {
    await setLanguage("vi");
    const done = setLanguage("de");
    expect(translate("test.new")).toBe("Mới");
    expect(page.lang).toBe("vi");
    await done;
    expect(translate("test.new")).toBe("New");
    expect(page.lang).toBe("de");
  });
});
