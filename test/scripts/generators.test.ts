import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkLevel } from "../../scripts/check-level.ts";
import { generators } from "../../scripts/generators/index.ts";
import { withBands } from "../../scripts/level-files.ts";
import { makeBatch } from "../../scripts/level-generator.ts";
import { random } from "../../src/core/economy/daily.ts";
import { Difficulty, LevelSource, Ranked } from "../../src/core/level.ts";
import { levelType } from "../../src/core/registry.ts";
import { shuffler, TURNS } from "../../src/core/vary.ts";

const LEVELS = fileURLToPath(new URL("../../levels", import.meta.url));

/** A type's hand-made levels, read as `pnpm levels:generate` reads them. */
const handMadeOf = (type: string) =>
  readdirSync(join(LEVELS, type))
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) =>
      LevelSource.parse(
        JSON.parse(readFileSync(join(LEVELS, type, name), "utf8")),
      ),
    );

describe("generators", () => {
  it.each(Object.keys(generators))(
    "%s: a batch of 10 is sound, mixed and without twins",
    (type) => {
      const generator = generators[type]();
      const { files } = makeBatch({
        type,
        generator,
        seed: "test",
        count: 10,
        start: 1,
        handMade: handMadeOf(type),
        known: [],
      });

      const levels = withBands(files);
      for (const [i, level] of levels.entries()) {
        expect(checkLevel(level, files[i]), level.id).toEqual([]);
      }
      const bands = levels.map((level) => level.difficulty);
      const hasSuperhard = levelType(type)?.superhard === true;
      const names = hasSuperhard ? Difficulty.options : Ranked.options;
      expect(
        names.map((band) => bands.filter((b) => b === band).length),
      ).toEqual(hasSuperhard ? [2, 5, 2, 1] : [2, 5, 3]);

      const boards = files.map((file) => generator.same(file.data));
      expect(new Set(boards).size).toBe(10);

      // The looks that the test mode gives a board are no other boards.
      const exam = levelType(type)?.exam;
      if (!exam) return;
      for (const [i, { id, data }] of files.entries())
        for (const turn of exam.turns?.(data) ?? TURNS)
          for (const seed of [1, 2, 3]) {
            const at = `${id}, turn ${turn}, seed ${seed}`;
            const shuffled = shuffler(random(`${id}:${turn}:${seed}`));
            const variant = exam.vary(data, turn, shuffled);
            expect(generator.same(variant), at).toBe(boards[i]);
          }
    },
    120_000, // CI is slower than the Macs this was timed on
  );
});
