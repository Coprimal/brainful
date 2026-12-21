import { describe, expect, it } from "vitest";
import { SHAPES } from "../../src/client/badges/shapes.tsx";
import { clientType, clientTypes } from "../../src/client/types/registry.ts";
import { badges } from "../../src/core/economy/badges.ts";

describe("clientType", () => {
  it("ignores inherited keys", () => {
    expect(clientType("toString")).toBeUndefined();
  });
});

describe("badges", () => {
  it("all have a picture", () => {
    const without = badges(Object.keys(clientTypes)).filter(
      (b) => !(b.type ? clientType(b.type)?.medal : SHAPES[b.icon]),
    );
    expect(without.map((b) => b.id)).toEqual([]);
  });
});
