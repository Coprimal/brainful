import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import easy from "../../levels/flags/fg-e01.json";
import hard from "../../levels/flags/fg-h02.json";
import medium from "../../levels/flags/fg-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/flags.ts";
import {
  COUNTRIES,
  LOOK_ALIKES,
  TWINS,
} from "../../src/core/types/flags-countries.ts";

const LEVELS = [easy, medium, hard] as unknown as Level[];

describe("flags", () => {
  it("knows 195 countries, each with its picture", () => {
    const files = readdirSync(
      fileURLToPath(
        new URL("../../node_modules/flag-icons/flags/4x3", import.meta.url),
      ),
    );
    expect(COUNTRIES.size).toBe(195);
    for (const code of COUNTRIES.keys()) {
      expect(code).toMatch(/^[a-z]{2}$/);
      expect(files).toContain(`${code}.svg`);
    }
    for (const code of [...TWINS, ...LOOK_ALIKES].flat())
      expect(COUNTRIES.has(code)).toBe(true);
  });

  it("accepts its own solution, not a wrong pick or a missing one", () => {
    for (const level of LEVELS) {
      const picks = solution(level.data)?.picks ?? [];
      expect(verify(level, { picks })).toEqual({ ok: true });
      expect(verify(level, { picks: ["fr", ...picks.slice(1)] }).ok).toBe(
        false,
      );
      expect(verify(level, { picks: picks.slice(1) }).ok).toBe(false);
    }
  });

  it("refuses an unknown code, a country asked twice and twins", () => {
    for (const show of ["name", "flag"]) {
      const { questions } = easy.data;
      const ok = (first: { ask: string; others: string[] }) =>
        schema.safeParse({ show, questions: [first, ...questions.slice(1)] })
          .success;
      expect(ok({ ask: "vn", others: ["fr", "jp", "br"] })).toBe(true);
      expect(ok({ ask: "vn", others: ["fr", "jp", "xx"] })).toBe(false);
      expect(ok({ ask: "vn", others: ["fr", "jp", "vn"] })).toBe(false);
      expect(ok({ ask: "jp", others: ["fr", "us", "br"] })).toBe(false);
      expect(ok({ ask: "ro", others: ["fr", "td", "br"] })).toBe(false);
      expect(ok({ ask: "vn", others: ["ro", "td", "br"] })).toBe(false);
    }
  });

  it("calls only rounds of well-known, clearly different flags direct", () => {
    expect(LEVELS.map((level) => direct(level.data))).toEqual([
      true,
      false,
      false,
    ]);
  });
});
