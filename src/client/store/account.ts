import { isDay, utcDay } from "../../core/day.ts";
import { doorNo } from "../../core/doors.ts";
import { balance } from "../../core/economy/ledger.ts";
import { MAX_FREEZES } from "../../core/economy/rules.ts";
import { type Earned, earnedOf } from "../../core/economy/solve.ts";
import { freezeDays, streakOf } from "../../core/economy/streak.ts";
import { type Api, isStatus, retry } from "../api.ts";
import type { GameBackend, GameState, SpendResult } from "./game.ts";
import { EMPTY, type GameData, isRecord, readData } from "./guest.ts";
import {
  parseJson,
  readText,
  removeText,
  type Store,
  storeKey,
  writeText,
} from "./storage.ts";

// The game of a signed-in player. The server has it; this browser keeps one
// copy, with the id of the player it belongs to, so the next visit shows it at
// once. The copy goes when the session does (sign-out, an expired or lost
// cookie), and it is never read as a guest's game nor sent to any account.

export const ACCOUNT_KEY = storeKey("account.v1");

/** The signed-in player. */
export type Me = {
  id: string;
  nickname: string;
  /** As core/avatar.ts says; empty in a copy from before there were any. */
  avatar: string;
  /** Anonymous on the leaderboards. */
  hidden: boolean;
};

export type Account = GameBackend & {
  /** Null: nobody is signed in, the game is the guest's. */
  me(): Me | null;
  /** Takes in the server's state, and with it who is signed in. */
  sync(): Promise<void>;
  /** Reads the copy again (another tab wrote it, or signed out). */
  reload(): void;
  editMe(change: Partial<Omit<Me, "id">>): Promise<void>;
  /** The player's own picture as their avatar: a JPEG in base64. */
  setPicture(data: string): Promise<void>;
  signOut(): Promise<void>;
  /** Deletes the account for good; then this is a guest's browser again. */
  deleteAccount(): Promise<void>;
};

type Session = { me: Me; data: GameData };

function readSession(raw: unknown): Session | null {
  if (!isRecord(raw) || !isRecord(raw.me)) return null;
  const { id, nickname, avatar, hidden } = raw.me;
  if (typeof id !== "string" || typeof nickname !== "string") return null;
  return {
    me: {
      id,
      nickname,
      avatar: typeof avatar === "string" ? avatar : "",
      hidden: hidden === true,
    },
    data: readData(raw),
  };
}

const EARNED: Earned = { base: 0, noHint: 0, daily: 0, trio: 0, streak: 0 };

function readEarned(raw: unknown): Earned {
  const earned = { ...EARNED };
  if (!isRecord(raw)) return earned;
  for (const key of Object.keys(earned) as (keyof Earned)[]) {
    if (typeof raw[key] === "number") earned[key] = raw[key];
  }
  return earned;
}

const NO_GAME: GameState = { ...EMPTY, balance: 0 };

export function createAccount(deps: {
  store: Store | undefined;
  api: Api;
  now(): number;
  wait(ms: number): Promise<void>;
  /** The server no longer knows this browser's session. */
  onSignedOut(): void;
}): Account {
  const { store, now, wait } = deps;
  const listeners = new Set<() => void>();
  /** The level, and the server's id of the play once it answered. */
  const plays = new Map<
    string,
    { levelId: string; attempt: Promise<string>; failed?: boolean }
  >();
  let session: Session | null = null;
  let state = NO_GAME;
  // An answer that was asked for before either of these moved on is old.
  let player = 0; // another player, or none
  let changes = 0; // a change got its answer
  let pending = 0; // changes on their way: their end syncs
  let hearts: Promise<unknown> = Promise.resolve();
  let profile: Promise<unknown> = Promise.resolve();
  let edits: Partial<Me>[] = []; // of `me`, not settled yet, oldest first
  let saved: Partial<Me> = {}; // `me` as the server has it, while there are any

  function set(next: Session | null) {
    if (next?.me.id !== session?.me.id) {
      player++;
      edits = [];
    }
    session = next;
    state = next
      ? { ...next.data, balance: balance(next.data.ledger) }
      : NO_GAME;
    for (const listener of [...listeners]) listener();
  }
  function save(next: Session) {
    writeText(
      ACCOUNT_KEY,
      JSON.stringify({ me: next.me, ...next.data }),
      store,
    );
    set(next);
  }
  function drop() {
    removeText(ACCOUNT_KEY, store);
    set(null);
  }
  const reload = () =>
    set(readSession(parseJson(readText(ACCOUNT_KEY, store))));

  const call: Api = async (method, path, body) => {
    const at = player;
    try {
      return await deps.api(method, path, body);
    } catch (e) {
      if (isStatus(e, 401) && session && at === player) {
        drop();
        deps.onSignedOut();
      }
      throw e;
    }
  };

  async function sync() {
    const at = player;
    for (;;) {
      const seen = changes;
      const next = readSession(await call("GET", "/api/progress"));
      if (at !== player || pending > 0) return;
      if (seen !== changes) continue;
      if (!next) throw new Error("/api/progress: not a player");
      save(next);
      return;
    }
  }
  /** Sends a change, then takes in what it led to (not waited for). */
  async function send(...args: Parameters<Api>): Promise<unknown> {
    pending++;
    try {
      return await call(...args);
    } finally {
      pending--;
      changes++;
      if (session) sync().catch(() => {}); // the next one catches up
    }
  }
  /** Shows a change at once; `undo` takes it back when it fails. */
  async function show(
    change: (s: Session) => Session,
    undo: (s: Session) => Session,
    request: () => Promise<unknown>,
  ) {
    const at = player;
    pending++;
    if (session) save(change(session));
    try {
      await request();
    } catch (e) {
      if (session && at === player) save(undo(session));
      throw e;
    } finally {
      pending--;
    }
  }

  async function spend(path: string, body: unknown = {}): Promise<SpendResult> {
    try {
      const result = await send("POST", path, body);
      if (isRecord(result) && result.ok === true) return { ok: true };
      return { ok: false, reason: "stars" };
    } catch (e) {
      const reason = isStatus(e, 404) ? "unknown-play" : "network";
      return { ok: false, reason };
    }
  }

  reload();
  return {
    me: () => session?.me ?? null,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sync,
    reload,

    async start(level, { dailyDay } = {}) {
      const id = `play-${plays.size + 1}`;
      const body = {
        levelId: level.id,
        ...(dailyDay && isDay(dailyDay) ? { dailyDay } : {}),
      };
      const attempt = retry(() => call("POST", "/api/attempts", body), {
        tries: 4,
        wait,
        // A late try would end the play started since.
        live: () => [...plays.keys()].at(-1) === id,
      }).then((r) => {
        if (isRecord(r) && typeof r.id === "string") return r.id;
        throw new Error("/api/attempts: no id");
      });
      attempt.catch(() => {}); // the solve tells
      plays.set(id, { levelId: level.id, attempt });
      return id;
    },

    async solve(playId, submission, _ms, guideMs) {
      const play = plays.get(playId);
      if (!play) return { ok: false, reason: "unknown-play" };
      const before = new Set(state.ledger.map((e) => e.id));
      let lost = false; // an answer never came: it may have been saved
      try {
        const id = await play.attempt;
        const result = await retry(
          () =>
            send("POST", `/api/attempts/${id}/submit`, {
              submission,
              ...(guideMs ? { guideMs } : {}),
            }).catch((e) => {
              lost ||= !isStatus(e, 404);
              throw e;
            }),
          { tries: 3, wait },
        );
        if (isRecord(result) && result.ok === true) {
          return { ok: true, earned: readEarned(result.earned) };
        }
        const timeUp = isRecord(result) && result.reason === "time-up";
        return { ok: false, reason: timeUp ? "time-up" : "unknown-play" };
      } catch (e) {
        if (isStatus(e, 401)) return { ok: false, reason: "signed-out" };
        if (!isStatus(e, 404)) return { ok: false, reason: "network" };
        if (!lost) return { ok: false, reason: "unknown-play" };
      }
      // Gone on the second try: the first one was the solve.
      await sync().catch(() => {});
      const { daySolves, solves, ledger } = state;
      // An account's days hold no door. One opened before counts as saved, which
      // costs nothing: it is practice, and only new rows are shown as earned.
      const { levelId } = play;
      const saved =
        doorNo(levelId) === null
          ? daySolves[utcDay(now())]?.includes(levelId)
          : Object.hasOwn(solves, levelId);
      if (!saved) {
        return { ok: false, reason: "network" };
      }
      const rows = ledger.filter((e) => e.kind === "earn" && !before.has(e.id));
      return {
        ok: true,
        earned: earnedOf(rows, solves[levelId]?.hinted ?? false),
      };
    },

    async fail(playId, submission) {
      const play = plays.get(playId);
      if (!play || play.failed) return;
      play.failed = true; // the server counts a level once
      try {
        const id = await play.attempt;
        await call("POST", `/api/attempts/${id}/submit`, { submission });
      } catch {} // only a count
    },

    takeHint: (levelId, n) => spend("/api/hints", { levelId, n }),
    buy(item) {
      if (item !== "freeze") return spend("/api/shop", { item });
      const day = utcDay(now());
      const { freezes } = streakOf(
        Object.keys(state.daySolves),
        freezeDays(state.ledger),
        day,
      );
      return freezes < MAX_FREEZES
        ? spend("/api/shop", { item, n: freezes + 1, day })
        : Promise.resolve({ ok: false, reason: "full" });
    },

    async extendTime(playId) {
      const id = await plays.get(playId)?.attempt.catch(() => undefined);
      return id
        ? spend(`/api/attempts/${id}/extend`)
        : { ok: false, reason: "unknown-play" };
    },

    async setTheme(theme) {
      const old = state.theme;
      const to = (t: typeof theme) => (s: Session) => ({
        ...s,
        data: { ...s.data, theme: t },
      });
      await show(to(theme), to(old), () => send("PATCH", "/api/me", { theme }));
    },

    async toggleHeart(levelId) {
      const on = !state.hearts.includes(levelId);
      const heart = (add: boolean) => (s: Session) => {
        const rest = s.data.hearts.filter((id) => id !== levelId);
        return {
          ...s,
          data: { ...s.data, hearts: add ? [...rest, levelId] : rest },
        };
      };
      await show(heart(on), heart(!on), () => {
        // One after another: the last press is the one that stays.
        const sent = hearts.then(() =>
          send(on ? "PUT" : "DELETE", `/api/favorites/${levelId}`),
        );
        hearts = sent.catch(() => {});
        return sent;
      });
    },

    async share() {
      await send("POST", "/api/share").catch(() => {}); // only a count
    },

    async editMe(change) {
      if (!session) return;
      const at = player;
      if (edits.length === 0) saved = session.me;
      edits = [...edits, change];
      const keys = Object.keys(change) as (keyof typeof change)[];
      /** Changed again since: this value is no longer wanted. */
      const newer = (key: keyof typeof change) =>
        edits.slice(edits.indexOf(change) + 1).some((edit) => key in edit);
      const undo = (s: Session) => {
        // To what the server has: the value before may have failed as well.
        const back = keys.filter((k) => !newer(k) && s.me[k] === change[k]);
        const old = Object.fromEntries(back.map((k) => [k, saved[k]]));
        return { ...s, me: { ...s.me, ...old } };
      };
      await show(
        (s) => ({ ...s, me: { ...s.me, ...change } }),
        undo,
        () => {
          // One after another: the last change is the one that stays.
          const sent = profile.then(async () => {
            if (at !== player) throw new Error("another player"); // not saved
            if (keys.every(newer)) return;
            await send("PATCH", "/api/me", change);
            if (at === player) saved = { ...saved, ...change };
          });
          profile = sent.catch(() => {});
          return sent;
        },
      ).finally(() => {
        edits = edits.filter((edit) => edit !== change);
      });
    },

    async setPicture(data) {
      const at = player;
      // In line with the edits: an animal picked after it stays.
      const sent = profile.then(async () => {
        if (at !== player) throw new Error("another player");
        const answer = await send("POST", "/api/me/picture", { data });
        if (!isRecord(answer) || typeof answer.avatar !== "string") {
          throw new Error("/api/me/picture: no avatar");
        }
        const { avatar } = answer;
        if (!session || at !== player) return;
        saved = { ...saved, avatar };
        if (edits.some((edit) => "avatar" in edit)) return;
        save({ ...session, me: { ...session.me, avatar } });
      });
      profile = sent.catch(() => {});
      await sent;
    },

    async signOut() {
      await deps.api("POST", "/api/auth/logout");
      drop();
    },
    async deleteAccount() {
      await call("DELETE", "/api/me");
      drop();
    },
  };
}
