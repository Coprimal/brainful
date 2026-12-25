import { describe, expect, it } from "vitest";
import { isBoardKey, isUndoKey } from "../../src/client/level/page-keys.ts";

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

describe("isUndoKey", () => {
  const undo = (k: string, mod = {}) =>
    isUndoKey({
      key: k,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...mod,
    });
  it("takes Cmd+Z and Ctrl+Z, with Caps Lock too", () => {
    expect(undo("z", { metaKey: true })).toBe(true);
    expect(undo("z", { ctrlKey: true })).toBe(true);
    expect(undo("Z", { metaKey: true })).toBe(true);
  });
  it("leaves plain Z, Redo and other keys alone", () => {
    expect(undo("z")).toBe(false);
    expect(undo("z", { metaKey: true, shiftKey: true })).toBe(false);
    expect(undo("z", { ctrlKey: true, altKey: true })).toBe(false);
    expect(undo("y", { ctrlKey: true })).toBe(false);
  });
});
