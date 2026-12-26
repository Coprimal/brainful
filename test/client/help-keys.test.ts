import { describe, expect, it } from "vitest";
import { clientTypes } from "../../src/client/types/registry.ts";

// Every registered type's keyboard help (How to play, computers only).

const MAX_WORDS = 8;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("keyboard help", () => {
  for (const [type, entry] of Object.entries(clientTypes)) {
    it(`${type}: short rows with key caps in both locales`, async () => {
      const { keys } = await entry.guide();
      const rows = typeof keys === "function" ? keys(undefined) : keys;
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
