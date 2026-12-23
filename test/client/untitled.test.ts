import { expect, it } from "vitest";
import { nextUntitled } from "../../src/client/create/untitled.ts";

it("numbers a new draft after the highest number in use", () => {
  const next = (...titles: string[]) => nextUntitled(titles, "Untitled");
  expect(next()).toBe("Untitled 1");
  expect(next("", "Untitled", "Cat")).toBe("Untitled 1");
  expect(next("Untitled 2", "Untitled 9", "Untitled 4")).toBe("Untitled 10");
  expect(next("Untitled 3 b", "Untitled3", "My Untitled 8")).toBe("Untitled 1");
  expect(next("Untitled 99999999999999999999")).toBe("Untitled 1");
});
