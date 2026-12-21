import { describe, expect, it } from "vitest";
import {
  newestFirst,
  nextLevelId,
  playOrder,
} from "../../src/client/level/order.ts";
import type { Level, Manifest } from "../../src/core/level.ts";

const level = (id: string): Level =>
  ({ id, type: "demo", difficulty: "easy" }) as Level;

// The glob gives files in name order; the manifest gives the play order.
const levels = new Map(
  ["a-e01", "a-h01", "a-m01", "b-e01", "z-extra"].map((id) => [id, level(id)]),
);
const manifest: Manifest = {
  tracks: [
    { type: "a", levels: ["a-e01", "a-m01", "a-h01"] },
    { type: "b", levels: ["b-e01", "b-missing"] },
  ],
};

describe("play order", () => {
  it("follows the manifest, then lists unlisted levels, skipping missing ones", () => {
    expect(playOrder(manifest, levels).map((l) => l.id)).toEqual([
      "a-e01",
      "a-m01",
      "a-h01",
      "b-e01",
      "z-extra",
    ]);
  });

  it("finds the next level across tracks, and none after the last", () => {
    expect(nextLevelId(manifest, levels, "a-e01")).toBe("a-m01");
    expect(nextLevelId(manifest, levels, "a-h01")).toBe("b-e01");
    expect(nextLevelId(manifest, levels, "z-extra")).toBeUndefined();
    expect(nextLevelId(manifest, levels, "nope")).toBeUndefined();
  });

  it("lists the newest type first on Home, levels still easy to hard", () => {
    expect(newestFirst(manifest, levels).map((l) => l.id)).toEqual([
      "b-e01",
      "a-e01",
      "a-m01",
      "a-h01",
      "z-extra",
    ]);
  });
});
