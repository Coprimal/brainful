import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readLevelFiles, stamp } from "../../scripts/level-files.ts";
import { levelType } from "../../src/core/registry.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("solution", () => {
  it.each(
    stamp(
      readLevelFiles(ROOT).map((l) => l.file),
      "2026-12-21",
    ).map((level) => [level.id, level] as const),
  )("%s: its type's rules accept it", (_id, level) => {
    const core = levelType(level.type);
    expect(core?.verify(level, core.solution(level.data))).toEqual({
      ok: true,
    });
  });
});
