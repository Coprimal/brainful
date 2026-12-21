import { beforeEach, describe, expect, it } from "vitest";
import {
  markSolved,
  resetSolvedHere,
  SOLVED_KEY,
  solvedIds,
} from "../../src/client/level/solved.ts";

function memory(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SOLVED_KEY, initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("solved store", () => {
  beforeEach(() => resetSolvedHere());

  it("stores each solved id once", () => {
    const store = memory();
    markSolved("k-e01", store);
    markSolved("k-e01", store);
    markSolved("g-m01", store);
    expect(JSON.parse(store.data.get(SOLVED_KEY) ?? "")).toEqual([
      "k-e01",
      "g-m01",
    ]);
    resetSolvedHere();
    expect([...solvedIds(store)].sort()).toEqual(["g-m01", "k-e01"]);
  });

  it("ignores junk and keeps only strings", () => {
    expect([...solvedIds(memory("{nope"))]).toEqual([]);
    expect([...solvedIds(memory('["a",1,null,"b"]'))]).toEqual(["a", "b"]);
  });

  it("keeps a solve for this page when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    markSolved("t-e01", broken);
    expect(solvedIds(broken).has("t-e01")).toBe(true);
    expect(solvedIds(undefined).has("t-e01")).toBe(true);
  });
});
