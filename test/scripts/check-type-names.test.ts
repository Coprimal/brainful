import { describe, expect, it } from "vitest";
import { check, ownerOf } from "../../scripts/check-type-names.ts";

const names = new Set(["trail", "maze"]);
const run = (file: string, src: string) => check(file, src, names, "/repo");

describe("check-type-names", () => {
  it("flags type comparisons and case labels", () => {
    expect(
      run("src/client/a.ts", 'if (level.type === "trail") {}'),
    ).toHaveLength(1);
    expect(
      run("src/client/a.ts", 'if ("maze" !== x.puzzleType) {}'),
    ).toHaveLength(1);
    expect(
      run("src/client/a.ts", 'switch (k) { case "trail": break; }'),
    ).toHaveLength(1);
  });

  it("allows bare strings, comments and the type's own files", () => {
    expect(
      run("src/client/a.ts", 'const n = "trail"; // type === "trail"'),
    ).toEqual([]);
    expect(
      run("src/client/types/trail/a.ts", 'if (type === "trail") {}'),
    ).toEqual([]);
    expect(
      run("src/core/types/trail-sim.ts", 'if (type === "trail") {}'),
    ).toEqual([]);
  });

  it("flags imports across type folders but not within one", () => {
    const src = 'import { x } from "./types/trail/entry.ts";';
    expect(run("src/client/app.tsx", src)).toHaveLength(1);
    expect(
      run("src/client/app.tsx", 'import("./types/maze/a.ts")'),
    ).toHaveLength(1);
    expect(run("src/client/types/trail/a.ts", 'import "./entry.ts";')).toEqual(
      [],
    );
    expect(
      run("src/client/types/maze/a.ts", 'import "../trail/x.ts";'),
    ).toHaveLength(1);
  });

  it("strips control characters from messages", () => {
    const [msg] = run("src/client/a\u001b[31m.ts", 'x.type === "trail"');
    expect(msg.includes(String.fromCharCode(27))).toBe(false);
  });

  it("finds a file's owning type", () => {
    expect(ownerOf("src/client/types/trail/View.tsx", names)).toBe("trail");
    expect(ownerOf("src/core/types/trail-solve.ts", names)).toBe("trail");
    expect(ownerOf("src/core/types/common.ts", names)).toBeNull();
  });
});
