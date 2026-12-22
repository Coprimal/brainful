import { afterEach, describe, expect, it } from "vitest";
import { checkText, type DemoText } from "../../src/client/help/script.ts";
import {
  markPlayed,
  resetSeenHere,
  SEEN_KEY,
  shouldAutoOpen,
} from "../../src/client/help/seen.ts";

const memory = (initial?: string) => {
  let value = initial;
  return {
    getItem: () => value ?? null,
    setItem: (_: string, v: string) => {
      value = v;
    },
    get value() {
      return value;
    },
  };
};

const text = (en: string): DemoText => ({ en, vi: en });

afterEach(() => {
  resetSeenHere();
});

describe("played types", () => {
  it("auto-opens once, then never", () => {
    const s = memory();
    expect(shouldAutoOpen("trail", s)).toBe(true);
    markPlayed("trail", s);
    expect(JSON.parse(s.value ?? "")).toEqual(["trail"]);
    resetSeenHere();
    expect(shouldAutoOpen("trail", s)).toBe(false);
    expect(shouldAutoOpen("maze", s)).toBe(true);
    expect(SEEN_KEY).toBe("brainful.help.seen.v1");
  });

  it("survives junk and blocked storage", () => {
    expect(shouldAutoOpen("trail", memory("{nope"))).toBe(true);
    expect(shouldAutoOpen("trail", memory('{"a":1}'))).toBe(true);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(shouldAutoOpen("trail", blocked)).toBe(false);
    expect(() => markPlayed("trail", blocked)).not.toThrow();
  });
});

describe("checkText", () => {
  it("accepts a short sentence and flags a long or missing one", () => {
    expect(checkText(text("Connect and fill"))).toEqual([]);
    expect(checkText(text("a b c d e f g h i j k l"))).toEqual([]);
    expect(
      checkText(text("a b c d e f g h i j k l m")).some((p) =>
        p.includes("words"),
      ),
    ).toBe(true);
    expect(checkText({ en: "Go", vi: " " })).toEqual(["no vi text"]);
  });
});
