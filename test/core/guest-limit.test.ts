import { expect, test } from "vitest";
import { GUEST_LEVELS, guestLocked } from "../../src/core/guest.ts";

const levels = (type: string) =>
  Array.from({ length: 25 }, (_, i) => ({ id: `${type}-${i + 1}`, type }));
const entries = [...levels("maze"), ...levels("trail")];

/** The first `n` levels of a type, solved. */
const solved = (type: string, n: number) =>
  Object.fromEntries(
    levels(type)
      .slice(0, n)
      .map(({ id }) => [id, {}]),
  );

test("a guest can solve 20 levels of a type", () => {
  expect(GUEST_LEVELS).toBe(20);
  expect(guestLocked(entries, solved("maze", 19), "maze-20")).toBe(false);
  expect(guestLocked(entries, solved("maze", 20), "maze-21")).toBe(true);
});

test("a solved level stays open", () => {
  expect(guestLocked(entries, solved("maze", 20), "maze-20")).toBe(false);
});

test("each type counts alone", () => {
  expect(guestLocked(entries, solved("maze", 20), "trail-1")).toBe(false);
  const both = { ...solved("maze", 19), ...solved("trail", 20) };
  expect(guestLocked(entries, both, "maze-20")).toBe(false);
});
