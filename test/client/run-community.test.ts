import { beforeEach, expect, it, vi } from "vitest";

// The texts read the page's language as soon as they load; Node has no page.
vi.hoisted(() => vi.stubGlobal("document", { documentElement: {} }));

import { type Api, HttpError } from "../../src/client/api.ts";
import { communityRun } from "../../src/client/community/run-community.ts";
import { setLocale, translate } from "../../src/client/i18n.ts";
import "../../src/client/level/strings.ts";
import type { LevelFile } from "../../src/core/level.ts";

const level: LevelFile = {
  id: "made-abcdefghijkl",
  type: "maze",
  difficulty: "easy",
  credit: { name: "Mai" },
  data: {},
};
const START = "/api/community/made-abcdefghijkl/start";
const SOLVE = "/api/community/made-abcdefghijkl/solve";
const PAST = { at: 1, ms: null, submission: 7 };

/** A run, and a server that answers with what `answer` gives or throws. */
function world({ signedIn = true, title = "Cat", past = false } = {}) {
  const w = {
    signedIn,
    log: [] as [path: string, body: unknown][],
    answer: async (_path: string): Promise<unknown> => ({ ok: true }),
  };
  const call: Api = async (_method, path, body) => {
    w.log.push([path, body]);
    return w.answer(path);
  };
  const run = communityRun(level, {
    title,
    author: "Mai",
    authorId: "p1",
    past: past ? PAST : null,
    signedIn: () => w.signedIn,
    call,
    wait: async () => {},
  });
  return Object.assign(w, { run, paths: () => w.log.map(([path]) => path) });
}
const fails = (e: Error) => async () => {
  throw e;
};

beforeEach(() => setLocale("en"));

it("sends nothing for a guest", async () => {
  const w = world({ signedIn: false });
  const id = await w.run.start();
  expect(id).not.toBe("");
  expect(await w.run.solve(id, 1, 1000)).toEqual({ ok: true, earned: null });
  expect(w.log).toEqual([]);
});

it("sends the solve only after its start got an answer", async () => {
  const w = world();
  let answered = () => {};
  w.answer = (path) =>
    path === START
      ? new Promise((done) => {
          answered = () => done({ ok: true });
        })
      : Promise.resolve({ ok: true, ms: 5 });
  const id = await w.run.start();
  const solve = w.run.solve(id, [1, 2], 1000);
  await new Promise((done) => setTimeout(done));
  expect(w.paths()).toEqual([START]);
  answered();
  expect(await solve).toEqual({ ok: true, earned: null });
  expect(w.log[1]).toEqual([SOLVE, { submission: [1, 2] }]);
});

it("solves also when the start could not be sent", async () => {
  const w = world();
  w.answer = async (path) => {
    if (path === START) throw new TypeError("offline");
    return { ok: true, ms: null };
  };
  const id = await w.run.start();
  expect(id).not.toBe("");
  expect(await w.run.solve(id, 1, 1000)).toEqual({ ok: true, earned: null });
  expect(w.paths()).toEqual([START, START, START, START, SOLVE]);
});

it("does not repeat the start of a play that is over", async () => {
  const w = world();
  let lose = () => {};
  w.answer = () =>
    new Promise((_, reject) => {
      lose = () => reject(new TypeError("offline"));
    });
  await w.run.start();
  const loseFirst = lose;
  await w.run.start();
  loseFirst();
  await new Promise((done) => setTimeout(done));
  expect(w.paths()).toEqual([START, START]);
});

it("tries a solve again after a lost connection", async () => {
  const w = world();
  const id = await w.run.start();
  let lost = 0;
  w.answer = async () => {
    if (lost++ < 2) throw new TypeError("offline");
    return { ok: true, ms: 5 };
  };
  expect(await w.run.solve(id, 1, 1000)).toEqual({ ok: true, earned: null });
});

it.each([
  ["gone", fails(new HttpError(404))],
  ["signed-out", fails(new HttpError(401))],
  ["network", fails(new TypeError("offline"))],
  ["unknown-play", fails(new HttpError(500))],
  ["unknown-play", async () => ({ ok: false, reason: "wrong" })],
  ["unknown-play", async () => null],
])("says why a solve was not saved: %s", async (reason, answer) => {
  const w = world();
  w.answer = answer;
  const id = await w.run.start();
  expect(await w.run.solve(id, 1, 1000)).toEqual({ ok: false, reason });
  for (const locale of ["en", "vi"] as const) {
    setLocale(locale);
    expect(translate(`unsaved.${reason}`)).not.toBe(`unsaved.${reason}`);
  }
});

it("tells a player whose session ended before the solve", async () => {
  const w = world();
  const id = await w.run.start();
  w.signedIn = false;
  w.answer = fails(new HttpError(401));
  const result = await w.run.solve(id, 1, 1000);
  expect(result).toEqual({ ok: false, reason: "signed-out" });
});

it("counts as solved before from the first solve on", async () => {
  expect(world({ past: true }).run.state().solvedBefore).toBe(true);
  const { run } = world();
  const before = run.state();
  expect(before.solvedBefore).toBe(false);
  let told = 0;
  run.subscribe(() => told++);
  await run.solve(await run.start(), 1, 1000);
  expect(told).toBe(1);
  expect(run.state()).not.toBe(before);
  expect(run.state().solvedBefore).toBe(true);
});

it("names the level and its author in the language of the moment", () => {
  const { run } = world({ title: "" });
  const by = (before: string) => ({ before, name: "Mai", href: "/player/p1" });
  expect([run.label, run.by]).toEqual(["Untitled", by("by")]);
  setLocale("vi");
  expect([run.label, run.by]).toEqual(["Chưa đặt tên", by("của")]);
  expect(world({ title: "<b>x</b>" }).run.label).toBe("<b>x</b>");
});
