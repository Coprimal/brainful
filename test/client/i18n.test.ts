import { describe, expect, it, vi } from "vitest";
import {
  addMessages,
  copyPlain,
  plain,
  setLanguage,
  translate,
  translator,
} from "../../src/client/i18n.ts";

// The page is told its language and the way it reads; Node has none.
const page = { lang: "", dir: "" };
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

describe("a language read from right to left", () => {
  // The marks around a run: left to right, right to left, by its first letter.
  const ltr = (text: string) => `\u2066${text}\u2069`;
  const rtl = (text: string) => `\u2067${text}\u2069`;
  const auto = (text: string) => `\u2068${text}\u2069`;
  const ar = translator({
    language: "ar",
    words: {
      "test.left|{n} left": "بقي {n}",
      Turn: "أدر",
      "{a}, {b}": "{a}، {b}",
    },
  });
  const say = (en: string, params?: Record<string, string | number>) =>
    ar({ en, vi: en }, params);

  it("turns the page around, and back", async () => {
    await setLanguage("ar");
    expect(page).toEqual({ lang: "ar", dir: "rtl" });
    await setLanguage("vi");
    expect(page).toEqual({ lang: "vi", dir: "ltr" });
  });

  it("marks each line with the way it reads, also one still in English", () => {
    expect(ar("test.left", { n: 3 })).toBe(rtl("بقي 3"));
    expect(ar("test.new")).toBe(ltr("New"));
    expect(say("One.\nTwo.")).toBe(`${ltr("One.")}\n${ltr("Two.")}`);
  });

  it("keeps a name whole, and what it said itself as it is", () => {
    expect(say("{a}, {b}", { a: "Zig (hard).", b: "7" })).toBe(
      rtl(`${auto("Zig (hard).")}، 7`),
    );
    expect(say("{a}, {b}", { a: say("Turn"), b: say("New") })).toBe(
      rtl(`${rtl("أدر")}، ${ltr("New")}`),
    );
  });

  it.each(["#2", "+5", "×2", "-3", "87%", "90°", "5+", "0–2", "2 × 3", "3/12"])(
    "keeps the signs of %s where they are",
    (number) => {
      expect(ar("test.left", { n: number })).toBe(rtl(`بقي ${ltr(number)}`));
    },
  );

  it.each(["12", "3D", "x-5"])("leaves %s alone", (word) => {
    expect(say(word)).toBe(ltr(word));
  });

  it("takes the marks out of a text that leaves the page", () => {
    expect(plain(say("{a}, {b}", { a: "Zig", b: "87%" }))).toBe("Zig، 87%");
  });

  it("takes the marks out of what is copied, and leaves other copies alone", () => {
    const copy = (selected: string, field: object | null = null) => {
      vi.stubGlobal("getSelection", () => selected);
      const setData = vi.fn();
      const preventDefault = vi.fn();
      const target = { closest: () => field };
      const event = { target, clipboardData: { setData }, preventDefault };
      copyPlain(event as unknown as ClipboardEvent);
      expect(preventDefault).toHaveBeenCalledTimes(setData.mock.calls.length);
      return setData.mock.calls[0];
    };
    expect(copy(`"${auto("Zig")}"`)).toEqual(["text/plain", '"Zig"']);
    expect(copy('"Zig"')).toBeUndefined();
    expect(copy(auto("Zig"), {})).toBeUndefined();
  });
});
