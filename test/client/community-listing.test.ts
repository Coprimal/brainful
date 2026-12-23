import { expect, it } from "vitest";
import {
  listPath,
  readListing,
  solvedPercent,
  typeHref,
} from "../../src/client/community/listing.ts";

it("keeps the view in the page's address, without what is the default", () => {
  expect(typeHref("some", {})).toBe("/type/some");
  expect(typeHref("some", { difficulty: "easy", page: 2 })).toBe(
    "/type/some?difficulty=easy&page=2",
  );
  expect(
    typeHref("some", {
      tab: "community",
      difficulty: "hard",
      sort: "played",
      page: 1,
    }),
  ).toBe("/type/some?tab=community&difficulty=hard&sort=played");
});

it("asks the server only for what is chosen, and for a page it knows", () => {
  expect(listPath("some", {})).toBe("/api/community?type=some");
  expect(listPath("some", { sort: "played", page: Infinity })).toBe(
    "/api/community?sort=played&page=9999&type=some",
  );
});

it("reads the list, drops broken levels and refuses another shape", () => {
  const entry = {
    id: "made-abcdefghij12",
    title: "",
    difficulty: "easy",
    author: "Ann",
    plays: 2,
    solves: 1,
  };
  const broken = [
    null,
    { ...entry, id: "../admin" },
    { ...entry, difficulty: "odd" },
    { ...entry, plays: "2" },
  ];
  expect(readListing({ entries: [...broken, entry], total: 5 })).toEqual({
    entries: [entry],
    total: 5,
  });
  expect(readListing({ entries: [] })).toBeUndefined();
  expect(readListing([])).toBeUndefined();
});

it("says 100% only when everybody solved it", () => {
  expect(solvedPercent(12, 7)).toBe(58);
  expect(solvedPercent(200, 199)).toBe(99);
  expect(solvedPercent(3, 3)).toBe(100);
});
