import { useEffect, useState } from "preact/hooks";
import type { Outcome } from "../../core/iq.ts";
import type { LocaleText } from "../../core/level.ts";
import { openSignIn } from "../account/SignIn";
import { api, HttpError, isStatus, retry, sleep } from "../api.ts";
import { account, useMe } from "../store/game.ts";
import { isRecord } from "../store/guest.ts";
import {
  parseJson,
  readText,
  removeText,
  type Store,
  storeKey,
  writeText,
} from "../store/storage.ts";

// The weekly IQ test as this browser knows it. The server has the test and its
// clocks (src/worker/iq.ts). Home loads this file at once: no zod here, and
// never the registry of types.

/** A closed puzzle; `ms` is the time it took. */
export type Done = { type: string; outcome: Outcome; ms: number };

/** `once`: the first answer handed in is final. `limit` in seconds. */
export type Card = { type: string; limit: number; once: boolean };

export type Running = {
  type: string;
  prompt: LocaleText | null;
  /** Null, with `leftMs` 0, when the server could not draw it: ask again. */
  data: unknown;
  /** The time left at `at`, this browser's clock; `leftOf` gives it as of now. */
  leftMs: number;
  at: number;
  once: boolean;
};

/** The unfinished test: puzzle `n` is on its ready card, or it is running. */
export type TestState = {
  id: string;
  size: number;
  n: number;
  /** Epoch ms; null until its first Start. */
  closesAt: number | null;
  done: Done[];
} & (
  | { card: Card; running?: undefined }
  | { running: Running; card?: undefined }
);

export type Average = { score: number; margin: number; tests: number };
export type Trend = { change: number; margin: number; clear: boolean };

/** `done` is shorter than `size` when the test was left for 24 hours. */
export type Result = {
  score: number;
  margin: number;
  size: number;
  done: Done[];
  average: Average | null;
  trend: Trend | null;
};

/** A finished test in the history; `average` as it stood after it. */
export type PastTest = {
  week: string;
  at: number;
  score: number;
  margin: number;
  average: number | null;
  played: number;
  size: number;
};

type Known = {
  test: TestState | null;
  /** The day from which a new test is possible; null: now. */
  next: string | null;
  /** The latest result. */
  last: Result | null;
  /** Oldest first. */
  history: PastTest[];
  average: Average | null;
  trend: Trend | null;
};

/**
 * What became of an answer that was kept over a reload or a sign-in: outcome 0
 * means it came too late, null that the puzzle was renewed and still runs.
 */
export type Resent = { n: number; outcome: Outcome | null };

export type IqState = {
  /** An answer did not get through; it is sent again until it does. */
  resending: boolean;
} & (
  | { kind: "guest" | "loading" | "failed" }
  /** `resent` stays until the player goes on. */
  | ({ kind: "ready"; resent: Resent | null } & Known)
);

type Ended =
  /** No such test for this player: to /iq. */
  | { kind: "gone" }
  /** The sign-in is open by now. */
  | { kind: "signed-out" }
  /** No connection, or an answer nobody expected. The same call may be made again. */
  | { kind: "failed" };

/** What the server says of the puzzle that was asked about. */
export type Reply =
  /** Its board and the time left. */
  | { kind: "running"; running: Running }
  /** Not started: its level was gone, so another one is on the ready card. */
  | { kind: "card"; card: Card }
  /**
   * Closed, by this request, by the clock or in another tab. `outcome` is null
   * when the test ended before it was started; `result` when the test is over.
   */
  | { kind: "closed"; outcome: Outcome | null; result: Result | null }
  /** Not a solution there, and still running: `startPuzzle` gives its board. */
  | { kind: "wrong" }
  | Ended;

/** `week`: this week's is used, and the state has the date of the next one. */
export type Opened =
  { kind: "open"; test: TestState } | { kind: "week" } | Ended;

// The answers' guards: they throw at anything that is not as src/worker/iq.ts
// has it, above all at a time left that is missing.

function bad(): never {
  throw new Error("/api/iq: not an answer");
}
const record = (v: unknown) => (isRecord(v) ? v : bad());
const text = (v: unknown) => (typeof v === "string" ? v : bad());
const number = (v: unknown) => (typeof v === "number" ? v : bad());
const orNull = <T>(v: unknown, read: (v: unknown) => T): T | null =>
  v === null ? null : read(v);
const list = <T>(v: unknown, read: (v: unknown) => T): T[] =>
  Array.isArray(v) ? v.map((item) => read(item)) : bad();
const outcome = (v: unknown): Outcome =>
  v === 0 || v === 1 || v === 2 || v === 3 ? v : bad();

function readDone(raw: unknown): Done {
  const d = record(raw);
  return { type: text(d.type), outcome: outcome(d.outcome), ms: number(d.ms) };
}

function readPrompt(raw: unknown): LocaleText {
  const p = record(raw);
  return { en: text(p.en), vi: text(p.vi) };
}

function readTest(raw: unknown): TestState {
  const t = record(raw);
  const test = {
    id: text(t.id),
    size: number(t.size),
    n: number(t.n),
    closesAt: orNull(t.closesAt, number),
    done: list(t.done, readDone),
  };
  if (t.card !== undefined) {
    const c = record(t.card);
    const once = c.once === true;
    return {
      ...test,
      card: { type: text(c.type), limit: number(c.limit), once },
    };
  }
  const r = record(t.running);
  return {
    ...test,
    running: {
      type: text(r.type),
      prompt: orNull(r.prompt, readPrompt),
      data: r.data,
      leftMs: number(r.leftMs),
      at: Date.now(),
      once: r.once === true,
    },
  };
}

function readAverage(raw: unknown): Average {
  const a = record(raw);
  return {
    score: number(a.score),
    margin: number(a.margin),
    tests: number(a.tests),
  };
}

function readTrend(raw: unknown): Trend {
  const t = record(raw);
  return {
    change: number(t.change),
    margin: number(t.margin),
    clear: t.clear === true,
  };
}

function readResult(raw: unknown): Result {
  const r = record(raw);
  return {
    score: number(r.score),
    margin: number(r.margin),
    size: number(r.size),
    done: list(r.done, readDone),
    average: orNull(r.average, readAverage),
    trend: orNull(r.trend, readTrend),
  };
}

function readPast(raw: unknown): PastTest {
  const p = record(raw);
  return {
    week: text(p.week),
    at: number(p.at),
    score: number(p.score),
    margin: number(p.margin),
    average: orNull(p.average, number),
    played: number(p.played),
    size: number(p.size),
  };
}

function readKnown(raw: unknown): Known {
  const k = record(raw);
  return {
    test: orNull(k.test, readTest),
    next: orNull(k.next, text),
    last: orNull(k.last, readResult),
    history: list(k.history, readPast),
    average: orNull(k.average, readAverage),
    trend: orNull(k.trend, readTrend),
  };
}

type Moved = { test: TestState; result: null } | { test: null; result: Result };

function readMoved(raw: unknown): Moved {
  const m = record(raw);
  return m.test === null
    ? { test: null, result: readResult(m.result) }
    : { test: readTest(m.test), result: null };
}

// The answer that solved a puzzle here, until the server has it. Every sign-in
// leaves the page, so after a 401 this is all that is left of it.

const KEPT_KEY = storeKey("iq.answer");
type Kept = { testId: string; n: number; submission: unknown };

function tabStore(): Store | undefined {
  try {
    return sessionStorage;
  } catch {
    return undefined;
  }
}

function readKept(): Kept | null {
  const raw = parseJson(readText(KEPT_KEY, tabStore()));
  if (!isRecord(raw) || raw.submission === undefined) return null;
  const { testId, n, submission } = raw;
  return typeof testId === "string" && typeof n === "number"
    ? { testId, n, submission }
    : null;
}

// The store.

const fresh = (id: string | undefined): IqState => ({
  kind: id ? "loading" : "guest",
  resending: false,
});
/** Whose test it is; undefined for a guest. */
let player = account.me()?.id;
let state = fresh(player);
/** Test replies so far: a load that was asked for before the latest is old. */
let changes = 0;
/** News of a kept answer that no load has shown yet. */
let unseen: Resent | null = null;
const listeners = new Set<(state: IqState) => void>();

function set(next: IqState) {
  state = next;
  for (const listener of [...listeners]) listener(next);
}
const setResending = (resending: boolean) => {
  if (state.resending !== resending) set({ ...state, resending });
};

account.subscribe(() => {
  const id = account.me()?.id;
  if (id === player) return;
  player = id;
  unseen = null;
  set(fresh(id));
});

/** Asked for again while it is on its way, a request is still the same one. */
const flights = new Map<string, Promise<unknown>>();
function share<T>(key: string, run: () => Promise<T>): Promise<T> {
  const flight = flights.get(key) as Promise<T> | undefined;
  if (flight) return flight;
  const started = run().finally(() => flights.delete(key));
  flights.set(key, started);
  return started;
}

/**
 * The test as it goes into the state: a board that is still the same stays the
 * same object, so a new time left changes nothing in its View.
 */
function sameBoard(test: TestState): TestState {
  const old = state.kind === "ready" ? state.test : null;
  if (!test.running || !old?.running) return test;
  if (old.id !== test.id || old.n !== test.n) return test;
  const { prompt, data } = old.running;
  const as = (r: Pick<Running, "prompt" | "data">) =>
    JSON.stringify([r.prompt, r.data]);
  return as(old.running) === as(test.running)
    ? { ...test, running: { ...test.running, prompt, data } }
    : test;
}

/** How far a test is: it only ever goes up. */
const place = (test: TestState) =>
  test.done.length * 2 + (test.running ? 1 : 0);

/** Takes in a reply about test `id`, unless the state is further already. */
function accept(id: string, { test, result }: Moved) {
  changes++;
  if (state.kind !== "ready" || state.test?.id !== id) return;
  if (result) {
    set({ ...state, test: null, last: result });
    void loadIq(); // the next date, the history
    return;
  }
  if (place(test) < place(state.test)) return;
  // A renewed puzzle says so while it runs.
  const stays = test.running && test.n === state.resent?.n;
  const resent = stays ? state.resent : null;
  set({ ...state, test: sameBoard(test), resent });
}

function replyOf(n: number, { test, result }: Moved): Reply {
  if (test?.n === n) {
    return test.running
      ? { kind: "running", running: test.running }
      : { kind: "card", card: test.card };
  }
  const { done } = test ?? result;
  return { kind: "closed", outcome: done[n - 1]?.outcome ?? null, result };
}

async function endedBy(e: unknown): Promise<Ended> {
  if (isStatus(e, 404)) {
    void loadIq(); // it is not this player's: what is?
    return { kind: "gone" };
  }
  if (!isStatus(e, 401)) return { kind: "failed" };
  // Only the account's own requests drop its copy in this browser.
  await account.sync().catch(() => {});
  return { kind: "signed-out" };
}

/** Something the player did: a session that is over opens the sign-in. */
async function act<T extends { kind: string }>(request: Promise<T>) {
  const reply = await request;
  if (reply.kind === "signed-out") openSignIn();
  return reply;
}

/** The longest wait before an answer is sent again. */
const MAX_WAIT_MS = 4000;

/** Sends until the server answers: again after no connection, a 429 or a 5xx. */
async function insist(path: string, body: unknown): Promise<unknown> {
  const at = player;
  for (let wait = 1000; ; wait = Math.min(2 * wait, MAX_WAIT_MS)) {
    try {
      return await api("POST", path, body);
    } catch (e) {
      const final =
        e instanceof HttpError && e.status !== 429 && e.status < 500;
      if (final) throw e;
      setResending(true);
      await sleep(wait);
      if (at !== player) throw e;
    }
  }
}

/** An answer on its way. */
type Sent = { submission: unknown; solved: boolean; reply: Promise<Reply> };
const sent = new Map<string, Sent>();

/** That of this puzzle, for a shell that opens after the one that sent it. */
export const sentAnswer = ({ id, n }: Asked) => sent.get(`${id} ${n}`);

/** `solved`: it checked out here, so it is kept until the server has it. */
function send(
  { id, n }: Asked,
  submission: unknown,
  solved: boolean,
): Promise<Reply> {
  const key = `${id} ${n}`;
  const known = sent.get(key);
  if (known) return known.reply;
  const run = async (): Promise<Reply> => {
    if (solved) {
      const kept: Kept = { testId: id, n, submission };
      writeText(KEPT_KEY, JSON.stringify(kept), tabStore());
    }
    const drop = () => solved && removeText(KEPT_KEY, tabStore());
    try {
      const raw = await insist(`/api/iq/${id}/answer`, { n, submission });
      drop();
      if (record(raw).ok === false) return { kind: "wrong" };
      const moved = readMoved(raw);
      accept(id, moved);
      return replyOf(n, moved);
    } catch (e) {
      if (isStatus(e, 404)) drop(); // another account's
      return endedBy(e);
    } finally {
      sent.delete(key);
      setResending(false);
    }
  };
  const reply = run();
  sent.set(key, { submission, solved, reply });
  return reply;
}

/** Sends the kept answer, if any; only once the server knows the player. */
async function sendKept(live: () => boolean): Promise<Resent | null> {
  const kept = readKept();
  if (!kept) return null;
  await retry(() => account.sync(), { tries: 3, wait: sleep, live });
  if (!live()) return null;
  const { testId, n, submission } = kept;
  const reply = await send({ id: testId, n }, submission, true);
  if (reply.kind === "wrong") return { n, outcome: null };
  return reply.kind === "closed" ? { n, outcome: reply.outcome } : null;
}

async function loadNow(): Promise<boolean> {
  const at = player;
  const live = () => at === player;
  if (state.kind === "failed") set({ ...state, kind: "loading" });
  try {
    unseen = (await sendKept(live)) ?? unseen;
    for (;;) {
      if (!live()) return false;
      const seen = changes;
      const raw = await retry(() => api("GET", "/api/iq"), {
        tries: 3,
        wait: sleep,
        live,
      });
      if (!live()) return false;
      if (seen !== changes) continue;
      const known = readKnown(raw);
      const before = state.kind === "ready" ? state.resent : null;
      const resent = unseen;
      unseen = null;
      set({
        ...known,
        test: known.test && sameBoard(known.test),
        kind: "ready",
        resending: state.resending,
        resent: resent ?? before,
      });
      return resent !== null;
    }
  } catch (e) {
    if (isStatus(e, 401)) await account.sync().catch(() => {});
    if (live() && state.kind !== "ready") set({ ...state, kind: "failed" });
    return false;
  }
}

/**
 * Asks for the test, after sending the kept answer if there is one: true when
 * that got its reply (`resent`). `useIq` calls it; else only "try again" needs
 * to. A guest asks nothing.
 */
export const loadIq = (): Promise<boolean> =>
  player ? share(`load ${player}`, loadNow) : Promise.resolve(false);

/** The open test, or a new one with its first ready card. */
export const openTest = (): Promise<Opened> =>
  act(
    share(`open ${player}`, async (): Promise<Opened> => {
      const at = player;
      try {
        // Not through `retry`: it would repeat a 409.
        const test = readTest(record(await api("POST", "/api/iq")).test);
        if (at !== player) return { kind: "gone" };
        changes++;
        const known = state.kind === "ready" ? state.test : null;
        const older = known?.id === test.id && place(test) < place(known);
        if (state.kind === "ready" && !older) {
          set({ ...state, test, resent: null });
        }
        return { kind: "open", test };
      } catch (e) {
        if (!isStatus(e, 409)) return endedBy(e);
        await loadIq();
        return { kind: "week" };
      }
    }),
  );

/** The news was seen in the test itself: no page need tell it again. */
export function dropNews() {
  unseen = null;
  if (state.kind === "ready" && state.resent) set({ ...state, resent: null });
}

/** Which puzzle: a `TestState` will do, also one the state has moved on from. */
export type Asked = Pick<TestState, "id" | "n">;

/**
 * Starts the puzzle on the ready card. For a running one it asks again, when
 * the page is visible again or the time is up: then take only the `leftMs`,
 * unless the board was refused as `wrong`.
 */
export const startPuzzle = ({ id, n }: Asked): Promise<Reply> =>
  act(
    share(`start ${id} ${n}`, async (): Promise<Reply> => {
      const at = player;
      try {
        const raw = await retry(
          () => api("POST", `/api/iq/${id}/start`, { n }),
          { tries: 3, wait: sleep, live: () => at === player },
        );
        const moved = readMoved(raw);
        accept(id, moved);
        return replyOf(n, moved);
      } catch (e) {
        return endedBy(e);
      }
    }),
  );

/**
 * The guide is open: the running puzzle's clock stands there until the next
 * request, at most for the ms this gives. Null: no answer, so it may go on, and
 * `startPuzzle` tells.
 */
export async function pausePuzzle({ id, n }: Asked): Promise<number | null> {
  try {
    const raw = await api("POST", `/api/iq/${id}/pause`, { n });
    return number(record(raw).pauseMs);
  } catch {
    return null;
  }
}

/**
 * Hands in an answer (null: a skip) and sends it until the server has replied;
 * meanwhile the state may say `resending`. `solved`: it is right here, so a
 * reload or a sign-in must not lose it; closed with outcome 0, it came too
 * late. The state is at the next puzzle with the reply: whoever shows this one
 * keeps it until Next.
 */
export const answerPuzzle = (
  puzzle: Asked,
  submission: unknown,
  solved: boolean,
): Promise<Reply> => act(send(puzzle, submission, solved));

/** The ms a running puzzle has left now, also when it was loaded long ago. */
export const leftOf = ({ leftMs, at }: Running): number =>
  Math.max(0, leftMs - (Date.now() - at));

/**
 * The state, for a page: loads it on every visit and for every new player.
 * `onResent`: a kept answer got its reply; `goesOn`: so does the test, at
 * /play/iq, else /iq has its result.
 */
export function useIq(onResent?: (goesOn: boolean) => void): IqState {
  const [value, setValue] = useState(state);
  const id = useMe()?.id;
  useEffect(() => {
    listeners.add(setValue);
    setValue(state);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  useEffect(() => {
    let live = true;
    loadIq().then((resent) => {
      if (resent && live)
        onResent?.(state.kind === "ready" && state.test !== null);
    });
    return () => {
      live = false;
    };
  }, [id]);
  return value;
}
