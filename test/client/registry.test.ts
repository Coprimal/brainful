import { describe, expect, it } from "vitest";
import { clientType } from "../../src/client/types/registry.ts";

describe("clientType", () => {
  it("ignores inherited keys", () => {
    expect(clientType("toString")).toBeUndefined();
  });
});
