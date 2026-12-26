import { env as testEnv } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DOOR_HINTS, doorId, GUEST_DOORS } from "../../src/core/doors.ts";
import { levelOf } from "../../src/worker/doors.ts";
import {
  get,
  giveStars,
  idOf,
  play,
  post,
  progress,
  signIn,
  solutionOf,
  startPlay,
  submit,
} from "./helpers.ts";

beforeEach(() =>
  vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2027, 0, 6, 12) }),
);
afterEach(() => vi.useRealTimers());

const behind = (n: number) => {
  const level = levelOf(doorId(n));
  if (!level) throw new Error(`no door ${n}`);
  return level;
};
const door = (n: number, cookie = "") => get(`/api/doors/${n}`, cookie);
const statusOf = async (n: number, cookie = "") =>
  (await door(n, cookie)).status;
const openDoor = async (cookie: string, n: number) =>
  submit(cookie, await startPlay(cookie, doorId(n)), solutionOf(behind(n)));

describe("doors", () => {
  it("neither serves nor starts a door past the next one", async () => {
    const cookie = await signIn("Doors");
    const start = async (n: number) =>
      (await post("/api/attempts", { levelId: doorId(n) }, cookie)).status;
    expect([await statusOf(1, cookie), await start(1)]).toEqual([200, 200]);
    expect([await statusOf(2, cookie), await start(2)]).toEqual([403, 404]);
    expect((await openDoor(cookie, 1)).ok).toBe(true);
    expect([await statusOf(2, cookie), await start(2)]).toEqual([200, 200]);
    expect([await statusOf(3, cookie), await start(3)]).toEqual([403, 404]);
  });

  it("serves a guest the first doors only", async () => {
    for (let n = 1; n <= GUEST_DOORS; n++) expect(await statusOf(n)).toBe(200);
    expect(await statusOf(GUEST_DOORS + 1)).toBe(401);
  });

  it("sells no hint past the limit", async () => {
    const cookie = await signIn("Door hints");
    await giveStars(cookie, 10);
    const hint = async (n: number) =>
      (await post("/api/hints", { levelId: doorId(1), n }, cookie)).status;
    for (let n = 1; n <= DOOR_HINTS; n++) expect(await hint(n)).toBe(200);
    expect(await hint(DOOR_HINTS + 1)).toBe(400);
    expect((await progress(cookie)).balance).toBe(10 - DOOR_HINTS);
  });

  it("does not name the level before it is solved", async () => {
    const cookie = await signIn("Door secret");
    await giveStars(cookie, 1);
    await post("/api/hints", { levelId: doorId(1), n: 1 }, cookie);
    const id = await startPlay(cookie, doorId(1));
    expect((await submit(cookie, id, null)).ok).toBe(false);
    const { id: realId } = behind(1);
    const progressText = async () =>
      (await get("/api/progress", cookie)).text();
    expect(await (await door(1, cookie)).text()).not.toContain(realId);
    expect(await progressText()).not.toContain(realId);
    // Counted for the door: a level's numbers are public.
    const { results } = await testEnv.DB.prepare(
      "SELECT level_id FROM fails WHERE player_id = ?",
    )
      .bind(await idOf(cookie))
      .all();
    expect(results).toEqual([{ level_id: doorId(1) }]);
    expect((await submit(cookie, id, solutionOf(behind(1)))).ok).toBe(true);
    expect(await progressText()).toContain(realId);
  });

  it("opens by a new solve of a level solved before, and pays nothing more", async () => {
    const cookie = await signIn("Door again");
    await play(cookie, behind(1));
    const { balance } = await progress(cookie);
    expect(balance).toBeGreaterThan(0);
    expect(await statusOf(2, cookie)).toBe(403);
    expect((await openDoor(cookie, 1)).ok).toBe(true);
    expect(await statusOf(2, cookie)).toBe(200);
    expect((await progress(cookie)).balance).toBe(balance);
  });
});
