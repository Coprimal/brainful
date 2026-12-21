import { describe, expect, it } from "vitest";
import type { KeyRow } from "../../src/client/help/script.ts";
import { KEYS as balance } from "../../src/client/types/balance/guide-data.ts";
import { KEYS as blocks } from "../../src/client/types/blocks/guide-data.ts";
import { KEYS as gems } from "../../src/client/types/gems/guide-data.ts";
import { KEYS as lights } from "../../src/client/types/lights/guide-data.ts";
import { KEYS as maze } from "../../src/client/types/maze/guide-data.ts";
import { KEYS as nonogram } from "../../src/client/types/nonogram/guide-data.ts";
import { clientTypes } from "../../src/client/types/registry.ts";
import { KEYS as sudoku6 } from "../../src/client/types/sudoku6/guide-data.ts";
import { KEYS as trail } from "../../src/client/types/trail/guide-data.ts";

// Every type's keyboard help (How to play, computers only). A new type must
// be added here, so its keys are checked too.
const ALL: Record<string, readonly KeyRow[]> = {
  trail,
  sudoku6,
  balance,
  gems,
  blocks,
  lights,
  nonogram,
  maze,
};

const MAX_WORDS = 8;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("keyboard help", () => {
  it("covers every registered type", () => {
    expect(Object.keys(ALL).sort()).toEqual(Object.keys(clientTypes).sort());
  });

  for (const [type, rows] of Object.entries(ALL)) {
    it(`${type}: short rows with key caps in both locales`, () => {
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.keys.length).toBeGreaterThan(0);
        for (const k of row.keys) expect(k.trim()).not.toBe("");
        for (const l of ["en", "vi"] as const) {
          const text = row.text[l];
          expect(text.trim()).not.toBe("");
          expect(words(text)).toBeLessThanOrEqual(MAX_WORDS);
        }
      }
    });
  }
});
