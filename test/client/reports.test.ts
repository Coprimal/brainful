import { expect, it } from "vitest";
import { byCount, ReportLists } from "../../src/client/community/reasons.ts";

const level = { id: "made-abcdefghij12", type: "some", title: "", author: "A" };
const reported = {
  ...level,
  difficulty: "easy",
  plays: 2,
  solves: 1,
  reasons: { copied: 1 },
};

it("reads what the server says, and refuses another shape", () => {
  const lists = {
    open: [reported],
    removed: [
      { ...level, reason: "broken" },
      { ...level, reason: null },
    ],
  };
  expect(ReportLists.parse(lists)).toEqual(lists);
  expect(ReportLists.safeParse({ open: [] }).success).toBe(false);
});

it("puts the most frequent reason first: the one a removal suggests", () => {
  expect(byCount({ broken: 1, copied: 3 })).toEqual([
    ["copied", 3],
    ["broken", 1],
  ]);
  // A tie: the order the reasons are shown in.
  expect(byCount({ other: 2, broken: 2 }).map(([r]) => r)).toEqual([
    "broken",
    "other",
  ]);
  expect(byCount({})).toEqual([]);
});
