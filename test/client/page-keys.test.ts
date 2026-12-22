import { describe, expect, it } from "vitest";
import { isBoardKey } from "../../src/client/level/page-keys.ts";

const key = (k: string, mod = {}) =>
  isBoardKey({ key: k, altKey: false, ctrlKey: false, metaKey: false, ...mod });

describe("isBoardKey", () => {
  it("takes the keys that play a board", () => {
    for (const k of ["ArrowUp", "w", "D", "5", "Backspace", "Delete"])
      expect(key(k), k).toBe(true);
  });
  it("leaves a focused button, the dialogs and the browser their keys", () => {
    for (const k of ["Enter", " ", "Tab", "Escape", "PageDown", "F5"])
      expect(key(k), k).toBe(false);
    expect(key("r", { metaKey: true })).toBe(false);
    expect(key("ArrowLeft", { altKey: true })).toBe(false);
  });
});
