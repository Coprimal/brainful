import { afterEach, beforeEach, expect, it } from "vitest";
import { TYPE_PRICE, TYPE_PRICES } from "../../src/core/economy/rules.ts";
import { allLevels } from "../../src/worker/levels.ts";
import {
  board,
  draft,
  giveStars,
  play,
  post,
  progress,
  publish,
  signIn,
  solutionOf,
} from "./helpers.ts";

// A puzzle type that has to be bought: here one of the free ones, on sale for
// the length of a test.
const { type } = board;
const level = allLevels.find((l) => l.type === type) ?? board;
beforeEach(() => {
  TYPE_PRICES[type] = TYPE_PRICE;
});
afterEach(() => {
  delete TYPE_PRICES[type];
});

const start = async (cookie: string) =>
  (await post("/api/attempts", { levelId: level.id }, cookie)).status;
const buy = async (cookie: string, item = `type:${type}`) =>
  (await post("/api/shop", { item }, cookie)).json();
const unlock = async (cookie: string) => {
  await giveStars(cookie, TYPE_PRICE);
  expect(await buy(cookie)).toEqual({ ok: true });
};

it("starts no play of a locked type until it is bought, once", async () => {
  const cookie = await signIn("New type");
  expect(await start(cookie)).toBe(404);
  const hint = { levelId: level.id, n: 1 };
  expect((await post("/api/hints", hint, cookie)).status).toBe(404);

  await giveStars(cookie, TYPE_PRICE - 1);
  expect(await buy(cookie)).toEqual({ ok: false, reason: "stars" });
  expect(await start(cookie)).toBe(404);

  const rich = await signIn("New type, rich");
  await unlock(rich);
  expect(await buy(rich)).toEqual({ ok: true }); // paid for already
  expect((await progress(rich)).balance).toBe(0);
  expect(await play(rich, level)).toMatchObject({ ok: true });
});

it("sells only the types that are on sale", async () => {
  const cookie = await signIn("Free type");
  await giveStars(cookie, TYPE_PRICE);
  delete TYPE_PRICES[type];
  for (const item of [`type:${type}`, "type:nope", "type:", "type:toString"]) {
    expect((await post("/api/shop", { item }, cookie)).status).toBe(400);
  }
  expect((await progress(cookie)).balance).toBe(TYPE_PRICE);
});

it("takes a guest's solve of a locked type only once it is bought", async () => {
  const cookie = await signIn("Guest of a new type");
  const solve = { submission: solutionOf(level), at: 0, ms: 1, hinted: false };
  const body = {
    solves: { [level.id]: solve },
    // No account ever gets a type from a guest's spends.
    spends: [{ id: `type:${type}`, kind: "spend", amount: TYPE_PRICE, at: 0 }],
  };
  const send = async () =>
    (await post("/api/progress/import", body, cookie)).json();
  await giveStars(cookie, TYPE_PRICE);
  expect(await send()).toMatchObject({
    refused: [level.id],
    droppedSpends: 1,
  });
  expect(await buy(cookie)).toEqual({ ok: true });
  expect(await send()).toMatchObject({ accepted: [level.id] });
});

it("keeps players' own levels of a locked type for who bought it", async () => {
  const author = await signIn("Author of a new type");
  const path = await draft(author);
  expect((await publish(path, author)).status).toBe(200);
  const made = path.replace("creations", "community");
  const solve = { submission: solutionOf(board) };

  const cookie = await signIn("Fan of a new type");
  expect((await post(`${made}/start`, {}, cookie)).status).toBe(404);
  expect((await post(`${made}/solve`, solve, cookie)).status).toBe(404);
  await unlock(cookie);
  expect((await post(`${made}/start`, {}, cookie)).status).toBe(200);
  expect((await post(`${made}/solve`, solve, cookie)).status).toBe(200);
});
