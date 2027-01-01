import { beforeEach, describe, expect, it } from "vitest";
import { type Api, HttpError } from "../../src/client/api.ts";
import { ACCOUNT_KEY, createAccount } from "../../src/client/store/account.ts";
import { createGame } from "../../src/client/store/facade.ts";
import {
  createGuest,
  type GameData,
  GUEST_KEY,
  readData,
} from "../../src/client/store/guest.ts";
import {
  enter,
  type ImportBody,
  importChunks,
  type Notice,
} from "../../src/client/store/session.ts";
import { utcDay } from "../../src/core/day.ts";
import { picksOf } from "../../src/core/economy/daily.ts";
import {
  freezeSpend,
  hintSpend,
  type LedgerEntry,
  solveEarn,
} from "../../src/core/economy/ledger.ts";
import type { LevelEntry } from "../../src/core/level.ts";

const T = Date.UTC(2027, 0, 6, 12);
const level: LevelEntry = {
  id: "maze-001",
  type: "maze",
  no: 1,
  difficulty: "easy",
  added: "2026-01-01",
};
const EARNED = { base: 1, noHint: 1, daily: 0, trio: 0, streak: 0 };
const offline = () => new TypeError("offline");

/** One browser, and a server that knows players by the browser's cookie. */
function world() {
  const disk = new Map<string, string>();
  const store = {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  };
  type Player = GameData & { imports: ImportBody[]; me: object };
  const players: Record<string, Player> = {};
  let played = level.id; // a door's id at a door, with this level behind it
  const w = {
    disk,
    store,
    players,
    cookie: null as string | null,
    log: [] as string[],
    notices: [] as Notice[],
    signedOut: 0,
    /** Runs before a request reaches the server. */
    before: (_path: string, _body: unknown) => {},
    /** Runs on the way back. */
    after: async (_path: string) => {},
    signInAs(id: string) {
      players[id] ??= { ...readData({}), imports: [], me: {} };
      w.cookie = id;
    },
  };
  const api: Api = async (method, path, body) => {
    w.log.push(`${method} ${path}`);
    w.before(path, body);
    if (path === "/api/auth/logout") {
      w.cookie = null;
      return { ok: true };
    }
    const p = w.cookie === null ? undefined : players[w.cookie];
    if (!p) throw new HttpError(401);
    const me = {
      id: w.cookie,
      nickname: `Player ${w.cookie}`,
      avatar: "fox-1",
      hidden: false,
      ...p.me,
    };
    let answer: unknown = { ok: true };
    if (path === "/api/progress") {
      const { imports: _, ...data } = p;
      answer = structuredClone({ ...data, me });
    } else if (path === "/api/progress/import") {
      const chunk = structuredClone(body) as ImportBody;
      p.imports.push(chunk);
      p.solves = { ...p.solves, ...(chunk.solves as GameData["solves"]) };
      p.hearts = [...new Set([...p.hearts, ...chunk.hearts])];
      answer = { accepted: [], refused: [], droppedSpends: 0 };
    } else if (path === "/api/attempts") {
      played = (body as { levelId: string }).levelId;
      answer = { id: "server-play" };
    } else if (path.endsWith("/submit")) {
      if (p.solves[played]) throw new HttpError(404); // the play is gone
      const solve = { at: T, ms: 1, hinted: false, submission: {} };
      p.solves = { [played]: solve, [level.id]: solve };
      p.daySolves = { [utcDay(T)]: [level.id] };
      p.ledger = [solveEarn(level.id, 2, T)];
      answer = { ok: true, earned: EARNED, durationMs: 1 };
    } else if (path === "/api/me") p.me = { ...p.me, ...(body as object) };
    else if (path === "/api/me/picture") {
      answer = { avatar: `pic-${(body as { data: string }).data}` };
      p.me = { ...p.me, ...(answer as object) };
    } else if (method === "PUT") p.hearts = [...p.hearts, "maze-001"];
    else if (method === "DELETE") p.hearts = [];
    await w.after(path);
    return answer;
  };
  /** A page load. */
  const open = () => {
    const wait = async () => {};
    const guest = createGuest({
      store,
      now: () => T,
      picks: async (days) => picksOf([level], days),
    });
    const account = createAccount({
      store,
      api,
      wait,
      now: () => T,
      onSignedOut: () => w.signedOut++,
    });
    const notify = (n: Notice) => void w.notices.push(n);
    return {
      guest,
      account,
      game: createGame(guest, account),
      enter: (fresh = false) =>
        enter({ store, account, guest, api, wait, notify }, fresh),
    };
  };
  const playAsGuest = async () => {
    const { guest } = open();
    await guest.solve(await guest.start(level), { x: 1 }, 5000);
    await guest.toggleHeart("maze-002");
  };
  return Object.assign(w, { open, playAsGuest });
}

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world();
});
const settle = () => new Promise((done) => setTimeout(done, 5));

describe("signing in", () => {
  it("moves the guest's progress, then empties the guest", async () => {
    await w.playAsGuest();
    w.signInAs("a");
    const page = w.open();
    expect(await page.enter(true)).toBe(true);
    expect(page.account.me()?.id).toBe("a");
    expect(Object.keys(page.account.state().solves)).toEqual([level.id]);
    expect(page.account.state().hearts).toEqual(["maze-002"]);
    expect(page.guest.state().solves).toEqual({});
    expect(w.disk.has(GUEST_KEY)).toBe(false);
    expect(w.notices).toEqual([
      { kind: "moved", bonus: 2, solves: 0, spends: 0 }, // the daily's
    ]);
    // The next visit: nothing left to send.
    await w.open().enter();
    expect(w.players.a?.imports).toHaveLength(1);
  });

  it("keeps the guest's progress until the server has all of it", async () => {
    await w.playAsGuest();
    const kept = w.disk.get(GUEST_KEY);
    w.signInAs("a");
    for (const error of [offline(), new HttpError(400), new HttpError(429)]) {
      w.before = (path) => {
        if (path.endsWith("/import")) throw error;
      };
      await w.open().enter(true);
      expect(w.disk.get(GUEST_KEY)).toBe(kept);
    }
    expect(w.notices.map((n) => n.kind)).toEqual(Array(3).fill("not-moved"));
    // Busy for a moment is only a wait.
    let busy = 3;
    w.before = (path) => {
      if (path.endsWith("/import") && busy-- > 0) throw new HttpError(429);
    };
    await w.open().enter();
    expect(w.disk.has(GUEST_KEY)).toBe(false);
    expect(Object.keys(w.players.a?.solves ?? {})).toEqual([level.id]);
  });

  it("keeps what another tab played as a guest meanwhile", async () => {
    await w.playAsGuest();
    w.signInAs("a");
    const other = w.open();
    let once = true;
    w.after = async (path) => {
      if (!path.endsWith("/import") || !once) return;
      once = false;
      await other.guest.toggleHeart("maze-003");
    };
    await w.open().enter(true);
    expect(w.disk.has(GUEST_KEY)).toBe(true);
    await w.open().enter();
    expect(w.players.a?.hearts).toEqual(["maze-002", "maze-003"]);
    expect(w.disk.has(GUEST_KEY)).toBe(false);
  });

  it("stops when another account signs in on the way", async () => {
    await w.playAsGuest();
    w.signInAs("a");
    const page = w.open();
    w.after = async (path) => {
      if (!path.endsWith("/import")) return;
      w.after = async () => {};
      w.signInAs("b"); // in another tab
      await w.open().account.sync();
      page.account.reload(); // the storage event
    };
    await page.enter(true);
    expect(page.account.me()?.id).toBe("b");
    expect(w.notices).toEqual([]);
    expect(w.disk.has(GUEST_KEY)).toBe(true);
  });

  it("has moved everything even when the server is lost right after", async () => {
    await w.playAsGuest();
    w.signInAs("a");
    let imported = false;
    w.after = async (path) => {
      if (path.endsWith("/import")) imported = true;
    };
    w.before = (path) => {
      if (imported && path === "/api/progress") throw offline();
    };
    await w.open().enter(true);
    expect(w.notices.map((n) => n.kind)).toEqual(["moved"]);
    expect(w.disk.has(GUEST_KEY)).toBe(false);
  });

  it("never leaves a sign-in the player cannot see", async () => {
    expect(await w.open().enter(true)).toBe(true); // refused: no other try
    // The server cannot say who it is: signed out again.
    w.signInAs("a");
    w.before = (path) => {
      if (path === "/api/progress") throw new HttpError(500);
    };
    expect(await w.open().enter(true)).toBe(true);
    expect(w.cookie).toBeNull();
    // Nor sign out: to be finished by the next visit.
    w.signInAs("a");
    w.before = () => {
      throw offline();
    };
    expect(await w.open().enter(true)).toBe(false);
    await w.open().enter(false); // not after a sign-in: no message
    expect(w.notices.map((n) => n.kind)).toEqual([
      "failed",
      "failed",
      "unfinished",
    ]);
    expect(w.cookie).toBe("a");
  });
});

describe("a player who changes during a play", () => {
  it("keeps a guest's solve for the account signed in meanwhile", async () => {
    const page = w.open();
    const play = await page.game.start(level);
    w.signInAs("a");
    await page.enter(true);
    expect(await page.game.solve(play, { x: 1 }, 5000)).toMatchObject({
      ok: true,
    });
    await w.open().enter();
    expect(Object.keys(w.players.a?.solves ?? {})).toEqual([level.id]);
    expect(w.disk.has(GUEST_KEY)).toBe(false);
  });

  it("saves an account's solve as a guest's once that is signed out", async () => {
    // Before the solve, and found out only by it.
    for (const known of [true, false]) {
      w = world();
      w.signInAs("a");
      const page = w.open();
      await page.enter(true);
      const play = await page.game.start(level);
      await settle();
      w.cookie = null;
      if (known) await page.account.sync().catch(() => {});
      expect(await page.game.solve(play, { x: 1 }, 5000)).toMatchObject({
        ok: true,
      });
      expect(page.account.me()).toBeNull();
      expect(page.game.state().solves[level.id]?.ms).toBe(5000);
      expect(w.signedOut).toBe(1);
    }
  });
});

describe("a session that ends", () => {
  /** Signed in as `a`, with progress on the account and a copy of it here. */
  const asA = async () => {
    await w.playAsGuest();
    w.signInAs("a");
    await w.open().enter(true);
    expect(w.disk.has(ACCOUNT_KEY)).toBe(true);
  };

  it("never shows or sends the account's data as a guest's", async () => {
    await asA();
    w.cookie = null; // expired
    const page = w.open();
    expect(page.account.me()?.id).toBe("a"); // the copy, until the server says
    await page.enter();
    expect(page.account.me()).toBeNull();
    expect(page.account.state().solves).toEqual({});
    expect(w.open().guest.state().solves).toEqual({});
    expect(w.disk.size).toBe(0);
    expect(w.signedOut).toBe(1);
  });

  it("gives the next account only what a guest played", async () => {
    await asA();
    w.cookie = null; // lost, and nobody noticed
    w.signInAs("b");
    const page = w.open();
    await page.enter(true);
    expect(page.account.me()?.id).toBe("b");
    expect(page.account.state().solves).toEqual({});
    expect(w.players.b?.imports).toEqual([]);

    await page.account.signOut();
    const { guest } = w.open();
    await guest.toggleHeart("maze-009");
    w.signInAs("c");
    await w.open().enter(true);
    expect(w.players.c?.imports).toMatchObject([
      { solves: {}, hearts: ["maze-009"] },
    ]);
  });

  it("forgets the account on sign-out, also while an answer is on its way", async () => {
    await asA();
    const { account } = w.open();
    const late = account.sync();
    await account.signOut();
    await late;
    expect(account.me()).toBeNull();
    expect(w.disk.size).toBe(0);
    expect(w.signedOut).toBe(0); // asked for: no message
  });

  it("stays signed in when signing out fails", async () => {
    await asA();
    w.before = () => {
      throw offline();
    };
    const { account } = w.open();
    await expect(account.signOut()).rejects.toThrow("offline");
    expect(account.me()?.id).toBe("a");
  });

  it("ends for a change the server refuses", async () => {
    await asA();
    const { account } = w.open();
    const play = await account.start(level);
    w.cookie = null;
    expect(await account.solve(play, {}, 1)).toEqual({
      ok: false,
      reason: "signed-out",
    });
    expect(account.me()).toBeNull();
  });
});

describe("playing on an account", () => {
  const signedIn = async () => {
    w.signInAs("a");
    const { account, enter } = w.open();
    await enter(true);
    return account;
  };

  it("saves a solve on the server and takes in its stars", async () => {
    const account = await signedIn();
    const play = await account.start(level);
    expect(await account.solve(play, {}, 1)).toEqual({
      ok: true,
      earned: EARNED,
    });
    await settle();
    expect(account.state().balance).toBe(2);
    expect(await account.solve("play-9", {}, 1)).toEqual({
      ok: false,
      reason: "unknown-play",
    });
  });

  it("knows a solve whose answer was lost from one that never arrived", async () => {
    const account = await signedIn();
    const play = await account.start(level);
    let lost = true;
    w.after = async (path) => {
      if (path.endsWith("/submit") && lost) {
        lost = false;
        throw offline();
      }
    };
    expect(await account.solve(play, {}, 1)).toEqual({
      ok: true,
      earned: EARNED,
    });
    w.before = () => {
      throw offline();
    };
    expect(await account.solve(await account.start(level), {}, 1)).toEqual({
      ok: false,
      reason: "network",
    });
  });

  it("knows a door's solve whose answer was lost, though no day has it", async () => {
    const account = await signedIn();
    const play = await account.start({ ...level, id: "door-1" });
    let lost = true;
    w.after = async (path) => {
      if (path.endsWith("/submit") && lost) {
        lost = false;
        throw offline();
      }
    };
    expect(await account.solve(play, {}, 1)).toEqual({
      ok: true,
      earned: EARNED,
    });
  });

  it("asks for the same freeze until the server's state has it", async () => {
    const account = await signedIn();
    const asked: unknown[] = [];
    w.before = (path, body) => {
      if (path === "/api/shop") asked.push(body);
    };
    await account.buy("freeze");
    await account.buy("freeze"); // the state does not have the first one yet
    const { a } = w.players;
    if (a) a.ledger = [freezeSpend(1, T)];
    await account.sync();
    await account.buy("freeze");
    const day = utcDay(T);
    expect(asked).toEqual([1, 1, 2].map((n) => ({ item: "freeze", n, day })));
    if (a) a.ledger = [freezeSpend(1, T), freezeSpend(2, T)];
    await account.sync();
    expect(await account.buy("freeze")).toEqual({ ok: false, reason: "full" });
    expect(asked).toHaveLength(3);
  });

  it("shows a heart at once and takes it back when it cannot be saved", async () => {
    const account = await signedIn();
    const hearts = () => account.state().hearts;
    const on = account.toggleHeart("maze-001");
    expect(hearts()).toEqual(["maze-001"]);
    const off = account.toggleHeart("maze-001");
    expect(hearts()).toEqual([]);
    await Promise.all([on, off]);
    await settle();
    expect(hearts()).toEqual([]);
    expect(w.players.a?.hearts).toEqual([]);

    w.before = () => {
      throw offline();
    };
    const failed = account.toggleHeart("maze-001");
    expect(hearts()).toEqual(["maze-001"]);
    await expect(failed).rejects.toThrow("offline");
    expect(hearts()).toEqual([]);
  });

  describe("quick changes of the profile", () => {
    /** What was sent to /api/me; the calls in `fail` (from 1) never arrive. */
    const watch = (...fail: number[]) => {
      const sent: unknown[] = [];
      w.before = (path, body) => {
        if (path !== "/api/me") return;
        sent.push(body);
        if (fail.includes(sent.length)) throw offline();
      };
      return sent;
    };

    /** The screen shows what the store made of it, not the next sync. */
    const noSync = () => {
      w.after = async (path) => {
        if (path === "/api/progress") throw offline();
      };
    };

    it("sends them one by one, without those changed again meanwhile", async () => {
      const account = await signedIn();
      const sent = watch();
      let running = 0;
      w.after = async (path) => {
        if (path !== "/api/me") return;
        expect(++running).toBe(1);
        await settle();
        running--;
      };
      const first = account.editMe({ avatar: "cat-1" });
      await Promise.resolve(); // on its way
      const rest = [
        account.editMe({ avatar: "dog-1" }),
        account.editMe({ nickname: "Ann", avatar: "bear-1" }),
        account.editMe({ avatar: "panda-1" }),
      ];
      expect(account.me()?.avatar).toBe("panda-1");
      await Promise.all([first, ...rest]);
      await settle();
      expect(sent).toEqual([
        { avatar: "cat-1" },
        { nickname: "Ann", avatar: "bear-1" }, // its name is still wanted
        { avatar: "panda-1" },
      ]);
      const last = { nickname: "Ann", avatar: "panda-1" };
      expect(account.me()).toMatchObject(last);
      expect(w.players.a?.me).toEqual(last);
    });

    it("keeps a newer change when an older one fails", async () => {
      const account = await signedIn();
      watch(1);
      noSync();
      const first = account.editMe({ avatar: "cat-1", hidden: true });
      await Promise.resolve();
      const second = account.editMe({ avatar: "dog-1" });
      await expect(first).rejects.toThrow("offline");
      expect(account.me()).toMatchObject({ avatar: "dog-1", hidden: false });
      await second;
      await settle();
      expect(account.me()?.avatar).toBe("dog-1");
      expect(w.players.a?.me).toEqual({ avatar: "dog-1" });
    });

    it("goes back to what the server has when the last one fails", async () => {
      const account = await signedIn();
      watch(1, 2);
      noSync();
      const first = account.editMe({ avatar: "cat-1" });
      await Promise.resolve();
      const second = account.editMe({ avatar: "dog-1" });
      const ends = await Promise.allSettled([first, second]);
      expect(ends.map((end) => end.status)).toEqual(["rejected", "rejected"]);
      expect(account.me()?.avatar).toBe("fox-1");
    });

    it("shows an own picture once it is saved, but not over a newer animal", async () => {
      const account = await signedIn();
      watch();
      noSync();
      await account.setPicture("1");
      expect(account.me()?.avatar).toBe("pic-1");
      const late = account.setPicture("2");
      const animal = account.editMe({ avatar: "dog-1" });
      await late;
      expect(account.me()?.avatar).toBe("dog-1");
      await animal;
      await settle();
      expect(account.me()?.avatar).toBe("dog-1");
    });

    it("sends nothing that waited to the next player", async () => {
      const account = await signedIn();
      const sent = watch();
      const first = account.editMe({ avatar: "cat-1" });
      await Promise.resolve();
      const second = account.editMe({ nickname: "Ann" });
      await account.signOut();
      await first;
      await expect(second).rejects.toThrow(); // so nothing says "Saved."
      expect(sent).toEqual([{ avatar: "cat-1" }]);
      expect(account.me()).toBeNull();
    });
  });
});

describe("import chunks", () => {
  it("stay under the limit, in order, with nothing left out", () => {
    const solves = Object.fromEntries(
      Array.from({ length: 300 }, (_, i) => [
        `maze-${i}`,
        { at: T, ms: 1, hinted: false, submission: "é".repeat(100) },
      ]),
    );
    const ledger: LedgerEntry[] = Array.from({ length: 200 }, (_, i) =>
      hintSpend("maze-1", i + 1, T - i),
    );
    const ids = Object.keys(solves);
    const chunks = importChunks({
      solves,
      ledger: [...ledger, solveEarn("maze-1", 2, T)],
      daySolves: { "2027-01-05": ids, "2027-01-06": ids },
      hearts: ids,
      theme: null,
      shares: 7,
    });
    expect(chunks.length).toBeGreaterThan(4);
    for (const chunk of chunks) {
      const bytes = new TextEncoder().encode(JSON.stringify(chunk)).length;
      expect(bytes).toBeLessThan(13 * 1024);
    }
    expect(chunks.flatMap((c) => Object.keys(c.solves))).toEqual(ids);
    const spends = chunks.flatMap((c) => c.spends);
    expect(spends).toEqual([...ledger].reverse()); // oldest first, no earns
    for (const day of ["2027-01-05", "2027-01-06"]) {
      expect(chunks.flatMap((c) => c.daySolves[day] ?? [])).toEqual(ids);
    }
    expect(chunks.flatMap((c) => c.hearts)).toEqual(ids);
    expect(Math.max(...chunks.map((c) => c.shares))).toBe(7);
    // Solves come before the first spend, and those before the first day.
    const first = (has: (c: ImportBody) => boolean) =>
      chunks.map(has).indexOf(true);
    const last = (has: (c: ImportBody) => boolean) =>
      chunks.map(has).lastIndexOf(true);
    const solving = (c: ImportBody) => Object.keys(c.solves).length > 0;
    const spending = (c: ImportBody) => c.spends.length > 0;
    expect(last(solving)).toBeLessThanOrEqual(first(spending));
    expect(importChunks(readData({}))).toEqual([]);
  });
});
