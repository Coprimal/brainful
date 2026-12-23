import { describe, expect, it } from "vitest";
import { SHAPES } from "../../src/client/badges/shapes.tsx";
import { clientType, clientTypes } from "../../src/client/types/registry.ts";
import { badges } from "../../src/core/economy/badges.ts";
import { levelType } from "../../src/core/registry.ts";

describe("clientType", () => {
  it("ignores inherited keys", () => {
    expect(clientType("toString")).toBeUndefined();
  });
});

describe("editor", () => {
  it("is only there for a type the core can take and rate", () => {
    const without = Object.keys(clientTypes).filter((type) => {
      const core = levelType(type);
      return clientType(type)?.editor && !(core?.creatable && core.rate);
    });
    expect(without).toEqual([]);
  });

  it("goes with the same English name in the core", () => {
    for (const type of Object.keys(clientTypes)) {
      const core = levelType(type);
      if (!core?.creatable) continue;
      expect(core.englishName).toBe(clientType(type)?.name.en);
    }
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
