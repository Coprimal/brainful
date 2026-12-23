import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type DraftState,
  draftKey,
  openDraft,
} from "../../src/client/create/draft.ts";
import { ADMIN_OWNER, cleanTitle } from "../../src/core/creation.ts";

const ID = "made-abcdefghijkl";
const KEY = draftKey(ID);

/** Like the browser's: answers come later, a stolen lock rejects its holder. */
function fakeLocks() {
  let rejectHolder = (_e: Error) => {};
  let holders = 0;
  const request = async (
    _name: string,
    _options: unknown,
    held: () => void,
  ) => {
    rejectHolder(new DOMException("stolen", "AbortError"));
    const stolen = new Promise((_, reject) => {
      rejectHolder = reject;
    });
    stolen.catch(() => {});
    await null;
    holders++;
    return Promise.race([stolen, held()]).finally(() => holders--);
  };
  return { held: () => holders > 0, request } as unknown as LockManager & {
    held(): boolean;
  };
}

/** One browser and a server that behaves like src/worker/creations.ts. */
function world() {
  const disk = new Map<string, string>();
  const locks = fakeLocks();
  const w = {
    disk,
    locks,
    gets: 0,
    path: "" as unknown, // of the last request
    down: false, // no load gets an answer
    level: { rev: 1, title: "One", doc: "a" as unknown, status: "draft" },
    player: "ann", // signed in; the level is hers
    puts: [] as { rev: number; title: string; doc: unknown }[],
    store: {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => void disk.set(k, v),
      removeItem: (k: string) => void disk.delete(k),
    },
    /** How a save travels: `arrive` is the server taking it in. */
    wire: async (arrive: () => Response): Promise<Response> => arrive(),
    copy: () => JSON.parse(disk.get(KEY) ?? "null"),
  };
  function put(text: string) {
    const { level } = w;
    const { rev, title, doc } = JSON.parse(text);
    if (cleanTitle(title) !== title || doc === "refused") {
      return Response.json({ error: "bad-request" }, { status: 400 });
    }
    if (level.status !== "draft") {
      return Response.json({ error: "not-draft" }, { status: 409 });
    }
    if (rev !== level.rev) {
      const { status: _, ...stored } = level;
      return Response.json({ error: "stale", ...stored }, { status: 409 });
    }
    w.level = { ...level, rev: rev + 1, title, doc };
    return Response.json({ rev: rev + 1 });
  }
  const fetch = async (path: unknown, init?: RequestInit) => {
    w.path = path;
    const mine = w.player === "ann";
    const notFound = () =>
      Response.json({ error: "not-found" }, { status: 404 });
    if (init?.method === "GET") {
      w.gets++;
      if (w.down) throw new TypeError("network");
      if (!mine) return notFound();
      return Response.json({ id: ID, type: "maze", ...w.level });
    }
    expect(init?.keepalive).toBe(true);
    const text = String(init?.body);
    w.puts.push(JSON.parse(text));
    return w.wire(() => (mine ? put(text) : notFound()));
  };
  /** A page load in a tab of this browser. */
  const open = async (withLocks = true) => {
    const page = new EventTarget();
    const draft = openDraft({
      id: ID,
      player: w.player,
      fetch,
      store: w.store,
      locks: withLocks ? locks : undefined,
      now: Date.now,
      page,
    });
    await pass(0);
    const fire = async (type: string, more = {}) => {
      page.dispatchEvent(Object.assign(new Event(type), more));
      await pass(0);
    };
    return Object.assign(draft, { fire });
  };
  return Object.assign(w, { open });
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const never = () => new Promise<Response>(() => {});

let w: ReturnType<typeof world>;
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 6) });
  w = world();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("saving", () => {
  it("waits for a pause in the edits, but not for long", async () => {
    const tab = await w.open();
    tab.edit({ doc: "b" });
    expect(w.copy()).toMatchObject({ rev: 1, title: "One", doc: "b" });
    await pass(1_999);
    expect(w.puts).toHaveLength(0);
    await pass(1);
    expect(w.puts).toHaveLength(1);
    expect(tab.state()).toMatchObject({ status: "saved", rev: 2 });
    expect(w.copy()).toBeNull();
    // Edits without a pause: 10 s after the first one.
    for (let i = 0; i < 10; i++) {
      tab.edit({ doc: i });
      expect(w.puts).toHaveLength(1);
      await pass(1_000);
    }
    expect(w.puts).toHaveLength(2);
    // One edit right after a save: 5 s after it.
    tab.edit({ doc: "c" });
    await pass(4_999);
    expect(w.puts).toHaveLength(2);
    await pass(1);
    expect(w.level.doc).toBe("c");
  });

  it("does not lose an edit made during a save", async () => {
    const tab = await w.open();
    let answer = () => {};
    w.wire = (arrive) =>
      new Promise((done) => {
        answer = () => done(arrive());
      });
    tab.edit({ doc: "b" });
    const flushed = tab.flush();
    tab.edit({ doc: "c" });
    await pass(9_000);
    expect(w.puts).toHaveLength(1); // one at a time
    answer();
    await pass(0);
    expect(w.copy()).toMatchObject({ rev: 2, doc: "c" });
    expect(w.puts).toHaveLength(2);
    answer();
    expect(await flushed).toEqual({ ok: true, rev: 3 });
    expect(w.level.doc).toBe("c");
    expect(w.copy()).toBeNull();
  });

  it("goes on by itself when the server is back, without a store", async () => {
    w.store.setItem = () => {
      throw new Error("full");
    };
    const tab = await w.open();
    w.wire = async () => Response.json({}, { status: 429 });
    tab.edit({ doc: "b" });
    expect(await tab.flush()).toEqual({ ok: false, why: "offline" });
    await pass(60_000); // after 5, 10 and 20 s
    expect(w.puts).toHaveLength(4);
    w.wire = async (arrive) => arrive();
    await tab.fire("online");
    expect(tab.state()).toMatchObject({ status: "saved", rev: 2 });
  });

  it("does not try sooner because of more edits while offline", async () => {
    const tab = await w.open();
    w.wire = async () => Response.json({}, { status: 500 });
    tab.edit({ doc: "b" });
    await pass(7_000); // the save, and once more after 5 s
    expect(w.puts).toHaveLength(2);
    tab.edit({ doc: "c" });
    await pass(6_000);
    tab.edit({ doc: "d" });
    await pass(3_999);
    expect(w.puts).toHaveLength(2);
    await pass(1); // 10 s after the second
    expect(w.puts).toHaveLength(3);
  });

  it("asks to sign in, and goes on after it", async () => {
    const tab = await w.open();
    w.wire = async () => Response.json({}, { status: 401 });
    tab.edit({ doc: "b" });
    await pass(600_000);
    expect(tab.state().status).toBe("signed-out");
    expect(w.puts).toHaveLength(1);
    expect(w.copy().doc).toBe("b");
    w.wire = async (arrive) => arrive();
    await tab.fire("visibilitychange");
    expect(w.level.doc).toBe("b");
  });

  it("keeps the last good title beside a refused one", async () => {
    const tab = await w.open();
    tab.edit({ title: " Two " });
    tab.edit({ title: "x".repeat(41) });
    tab.edit({ doc: "b" });
    expect(tab.state()).toMatchObject({
      title: "x".repeat(41),
      titleError: true,
    });
    expect(tab.toSave()).toEqual({ title: "Two", doc: "b" });
    await tab.flush();
    expect(w.level).toMatchObject({ title: "Two", doc: "b" });
  });

  it.each(["gone", "refused"])("ends for good when %s", async (why) => {
    const tab = await w.open();
    const doc = why === "refused" ? why : "b";
    if (why === "gone") w.level.status = "published";
    tab.edit({ doc });
    expect(await tab.flush()).toEqual({ ok: false, why });
    await tab.fire("online");
    await pass(600_000);
    expect(w.puts).toHaveLength(1);
    // The edit is still there for "Copy", after a reload too.
    const mine = {
      status: why,
      loaded: true,
      type: "maze",
      doc,
      unsent: true,
    };
    expect(tab.state()).toMatchObject(mine);
    expect((await w.open()).state()).toMatchObject(mine);
  });
});

describe("a load without an answer", () => {
  it.each(["a first open", "editHere"])(
    "takes no edits after %s, then loads by itself",
    async (how) => {
      const old = await w.open();
      const other = await w.open();
      other.edit({ doc: "b" });
      const copy = w.copy();
      w.down = true;
      let tab = old;
      if (how === "editHere") {
        old.editHere();
        await pass(0);
      } else tab = await w.open();
      const doc = how === "editHere" ? "a" : undefined; // the old one, or none
      const waiting = { status: "offline", loaded: false, doc };
      expect(tab.state()).toMatchObject(waiting);
      tab.edit({ title: "Lost", doc: "x" });
      expect(tab.state()).toMatchObject(waiting);
      expect(w.copy()).toEqual(copy);

      const seen: DraftState[] = [];
      tab.subscribe(() => seen.push(tab.state()));
      w.down = false;
      await pass(5_000);
      // The first state that says so has the unsent edit in it.
      const loaded = { status: "unsaved", title: "One", doc: "b" };
      expect(seen.find((s) => s.loaded)).toMatchObject(loaded);
      await pass(5_000);
      expect(tab.state()).toMatchObject({ status: "saved", doc: "b" });
      expect(w.level.doc).toBe("b");
    },
  );
});

describe("a rev that does not match", () => {
  const conflict = async () => {
    const tab = await w.open();
    w.level = { ...w.level, rev: 5, doc: "theirs" }; // another browser
    tab.edit({ doc: "mine" });
    await pass(2_000);
    expect(tab.state()).toMatchObject({
      status: "conflict",
      doc: "mine",
      other: { rev: 5, title: "One", doc: "theirs" },
    });
    return tab;
  };

  it("stops saving in a real conflict until the player picks", async () => {
    const tab = await conflict();
    tab.edit({ doc: "mine too" });
    await pass(60_000);
    expect(w.puts).toHaveLength(1);
    expect(await tab.flush()).toEqual({ ok: false, why: "conflict" });
    expect(w.level.doc).toBe("theirs");
    // Still one after a reload.
    const next = await w.open();
    expect(next.state()).toMatchObject({ status: "conflict", doc: "mine too" });
    // The first tab has lost the lock: its buttons do nothing any more.
    const copy = w.copy();
    tab.keepMine();
    tab.useOther();
    await pass(0);
    expect(w.puts).toHaveLength(1);
    expect(w.copy()).toEqual(copy);
    next.keepMine();
    await pass(0);
    expect(w.level).toMatchObject({ rev: 6, doc: "mine too" });
    expect(next.state()).toMatchObject({ status: "saved", other: null });
  });

  it("can take the other version", async () => {
    const tab = await conflict();
    tab.useOther();
    expect(tab.state()).toMatchObject({ status: "saved", doc: "theirs" });
    expect(w.copy()).toBeNull();
    tab.edit({ doc: "more" });
    expect(await tab.flush()).toEqual({ ok: true, rev: 6 });
  });

  // The page that sent the save never sees its answer. It reached the server
  // before the page opened again, or only after the new page asked.
  it.each(["before", "after"])(
    "is no conflict after a page hide, saved %s",
    async (when) => {
      const tab = await w.open(false);
      let arrive = () => {};
      w.wire = (put) => {
        expect(w.copy().sent).toHaveLength(1); // stored before it leaves
        arrive = () => void put();
        return never();
      };
      tab.edit({ doc: "b" });
      await tab.fire("pagehide");
      tab.edit({ doc: "c" }); // too late for that request
      expect(w.puts).toHaveLength(1);
      if (when === "before") arrive();
      w.wire = async (put) => {
        arrive();
        arrive = () => {};
        return put();
      };
      const next = await w.open(false);
      expect(next.state().doc).toBe("c");
      await pass(5_000);
      expect(next.state()).toMatchObject({ status: "saved", doc: "c", rev: 3 });
      expect(w.level.doc).toBe("c");
      expect(w.copy()).toBeNull();
    },
  );

  it("is no conflict after a lost answer and another edit", async () => {
    const tab = await w.open();
    w.wire = async (arrive) => {
      arrive();
      throw new TypeError("network");
    };
    tab.edit({ doc: "b" });
    await tab.flush();
    w.wire = async () => {
      throw new TypeError("network");
    };
    tab.edit({ doc: "c" }); // on the wire too, and never there
    await tab.flush();
    w.wire = async (arrive) => arrive();
    tab.edit({ doc: "d" });
    expect(await tab.flush()).toEqual({ ok: true, rev: 3 });
    expect(w.level.doc).toBe("d");
  });
});

describe("two players in one browser", () => {
  it("leaves the first one's unsent edit for their next visit", async () => {
    const tab = await w.open();
    w.wire = async () => Response.json({}, { status: 401 });
    tab.edit({ doc: "b" });
    await tab.flush();
    w.player = "bob";
    w.wire = async (arrive) => arrive();
    await tab.close(); // tries once more, with Bob's session
    const copy = w.copy();
    expect(copy).toMatchObject({ player: "ann", doc: "b" });

    const his = await w.open();
    const nothing = { status: "gone", loaded: false, unsent: false };
    expect(his.state()).toMatchObject({ ...nothing, doc: undefined });
    his.edit({ doc: "x" });
    await his.close();
    expect(w.copy()).toEqual(copy);

    w.player = "ann";
    await w.open();
    await pass(5_000);
    expect(w.level.doc).toBe("b");
    expect(w.copy()).toBeNull();

    // Only the admin's requests ask for the admin's drafts.
    expect(w.path).toBe(`/api/creations/${ID}`);
    w.player = ADMIN_OWNER;
    await w.open();
    expect(w.path).toBe(`/api/creations/${ID}?as=admin`);
  });
});

describe("two tabs", () => {
  it("removes a saved copy that this tab could not write itself", async () => {
    const { setItem } = w.store;
    const one = await w.open();
    w.store.setItem = () => {
      throw new Error("full");
    };
    one.edit({ doc: "b" });
    await one.flush();
    w.store.setItem = setItem;
    const two = await w.open();
    w.wire = async () => Response.json({}, { status: 500 });
    two.edit({ doc: "c" });
    await two.flush();
    one.editHere();
    await pass(0);
    // The other tab once more: what it wrote is newer than what this one has.
    two.editHere();
    await pass(0);
    two.edit({ doc: "d" });
    await two.flush();
    w.wire = async (arrive) => arrive();
    one.editHere();
    await pass(5_000);
    expect(one.state()).toMatchObject({ status: "saved", doc: "d" });
    expect(w.copy()).toBeNull();
  });

  it("hands the last edit to the new one, and the old one stops", async () => {
    const old = await w.open();
    let answer = () => {};
    w.wire = (arrive) => {
      const res = arrive();
      return new Promise((done) => {
        answer = () => done(res);
      });
    };
    old.edit({ doc: "b" });
    const flushed = old.flush();
    old.edit({ doc: "c" });
    w.wire = never;
    const tab = await w.open();
    expect(tab.state().doc).toBe("c");
    tab.edit({ doc: "d" });
    const copy = w.copy();
    const { length } = w.puts;

    answer(); // the old tab's save, once it has lost the lock
    expect(await flushed).toEqual({ ok: false, why: "elsewhere" });
    old.edit({ doc: "x" });
    await old.fire("pagehide");
    await pass(1_000);
    expect(old.state()).toMatchObject({ status: "elsewhere", doc: "c" });
    expect(w.copy()).toEqual(copy);
    expect(w.puts).toHaveLength(length);

    w.wire = async (arrive) => arrive();
    old.editHere();
    await pass(5_000);
    expect(tab.state().status).toBe("elsewhere");
    expect(old.state()).toMatchObject({ status: "saved", doc: "d" });
    expect(w.level.doc).toBe("d");
  });

  it("without locks do not remove each other's edits", async () => {
    const one = await w.open(false);
    const two = await w.open(false);
    w.wire = async (arrive) => {
      two.edit({ doc: "c" });
      return arrive();
    };
    one.edit({ doc: "b" });
    await one.flush();
    expect(one.state()).toMatchObject({ status: "saved", doc: "b" });
    expect(w.copy().doc).toBe("c");
  });

  it("takes the lock again when the page comes back from the cache", async () => {
    const tab = await w.open();
    const other = await w.open();
    other.edit({ doc: "b" });
    await tab.fire("pageshow", { persisted: true });
    await pass(5_000);
    expect(other.state().status).toBe("elsewhere");
    tab.edit({ doc: "c" });
    expect(w.locks.held()).toBe(true);
    await tab.close();
    await pass(0);
    expect(w.level.doc).toBe("c");
    expect(w.locks.held()).toBe(false);
    // The page's events do nothing any more.
    const { gets } = w;
    await tab.fire("pageshow", { persisted: true });
    expect(w.gets).toBe(gets);
  });
});
