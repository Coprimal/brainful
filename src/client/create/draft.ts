import { ADMIN_OWNER, cleanTitle, isCreationId } from "../../core/creation.ts";
import { isRecord } from "../store/guest.ts";
import {
  parseJson,
  readText,
  removeText,
  type Store,
  storeKey,
  writeText,
} from "../store/storage.ts";

// Autosave of one level draft. Every edit is written to this browser at once
// and sent to the server a little later. The copy here goes only when the
// server has all of it, so an edit outlives a closed tab, a lost answer, an
// expired session and a server that is away.

export type DraftStatus =
  | "loading"
  | "saved"
  | "unsaved"
  | "saving"
  /** No usable answer (429 and 5xx too): tried again by itself. */
  | "offline"
  /** Tried again after an edit, on a flush and when the page shows again. */
  | "signed-out"
  /** Changed somewhere else too: waits for `keepMine` or `useOther`. */
  | "conflict"
  /** Another tab of this browser edits it now: waits for `editHere`. */
  | "elsewhere"
  /** Published, taken down or deleted: never saved again. */
  | "gone"
  /** The server does not take this document: never saved again. */
  | "refused";

export type Version = { rev: number; title: string; doc: unknown };

export type DraftState = Version & {
  status: DraftStatus;
  /**
   * `title` and `doc` are the draft's. False until a load has succeeded, and
   * again from `editHere` or the back/forward cache until the next one has:
   * before that `doc` is undefined or an old one, also when `offline` or
   * `signed-out`. Stays false when the draft is `gone` and this browser has no
   * copy: there is nothing to edit.
   */
  loaded: boolean;
  /** The level's type; null while it is not known. */
  type: string | null;
  /** "draft", "published" ...; null when not known, or deleted. */
  serverStatus: string | null;
  /** `title` is as typed; when it breaks the rule, the last good one is saved. */
  titleError: boolean;
  /**
   * `title` and `doc` hold edits the server does not have. After `gone` or
   * `refused`, "Copy" makes its new draft from them.
   */
  unsent: boolean;
  /** In a conflict: what the server has. */
  other: Version | null;
};

/** `rev` is the saved one; `why` is the status that kept it from saving. */
export type Flushed =
  { ok: true; rev: number } | { ok: false; why: DraftStatus };

export type Draft = {
  /** The same object until something changes. */
  state(): DraftState;
  /** What a save would send now: with the last good title, not the typed one. */
  toSave(): Pick<Version, "title" | "doc">;
  subscribe(listener: () => void): () => void;
  /**
   * Ignored unless `loaded` is true and the status is not `elsewhere`: the
   * editor is enabled only then.
   */
  edit(change: { title?: string; doc?: unknown }): void;
  /** Saves at once; resolves when the latest edit is saved, or cannot be. */
  flush(): Promise<Flushed>;
  keepMine(): void;
  useOther(): void;
  editHere(): void;
  /** Saves what is left, then lets go of the lock. */
  close(): Promise<void>;
};

const QUIET_MS = 2_000; // after the last edit
const LATEST_MS = 10_000; // after the first unsaved one
const GAP_MS = 5_000; // after the save before
const MAX_PAUSE_MS = 60_000;
const TIMEOUT_MS = 15_000;

/** No request leaves in these. */
const STOPPED: DraftStatus[] = ["conflict", "elsewhere", "gone", "refused"];

/**
 * Every request for an owner's levels goes here; `rest` follows the list's
 * path. The admin's own say so: the worker takes all others for a player's.
 */
export const creationsPath = (owner: string, rest = "") =>
  `/api/creations${rest}${owner === ADMIN_OWNER ? `?as=${ADMIN_OWNER}` : ""}`;

/** Where the copy lies, for a page that deletes a draft or has copied it. */
export const draftKey = (id: string) => storeKey(`draft.${id}`);

// Two versions are the same when their JSON text is. That holds because the
// server stores JSON.stringify(doc) and answers with it parsed: this keeps the
// order of the keys, and printing it once more gives the same text.
const print = (v: Omit<Version, "rev">) => JSON.stringify([v.title, v.doc]);

/** 53 bits (cyrb53). Not crypto.subtle: a page hide cannot wait for it. */
export function fingerprint(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507);
  a ^= Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507);
  b ^= Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

function readVersion(raw: unknown): Version | null {
  if (!isRecord(raw) || !("doc" in raw)) return null;
  const { rev, title, doc } = raw;
  if (typeof rev !== "number" || typeof title !== "string") return null;
  return { rev, title, doc };
}

/**
 * `sent`: a fingerprint of every different save put on the wire since `rev`.
 * Any of them may have arrived without its answer. `type` is there for a draft
 * deleted elsewhere: only this copy can still tell what to make of it.
 * `player` made the edits: sign-out leaves the copy for their next visit.
 */
type Copy = Version & { player: string; type: string | null; sent: string[] };

/** Null for another player's copy too: it is not touched, and it stays. */
function readCopy(
  text: string | null | undefined,
  player: string,
): Copy | null {
  const raw = parseJson(text);
  const version = readVersion(raw);
  if (!version || !isRecord(raw) || raw.player !== player) return null;
  const { type, sent } = raw;
  return {
    ...version,
    player,
    type: typeof type === "string" ? type : null,
    sent: Array.isArray(sent) ? sent.filter((s) => typeof s === "string") : [],
  };
}

let closing: Promise<void> | undefined;

/** Until the closed drafts have saved what was left; undefined: they have. */
export const draftsClosing = () => closing;

/**
 * Opens the draft at once, taking it over from an older tab. Throws when `id`
 * is not a creation's: it comes from the address, so the page checks it first.
 */
export function openDraft(deps: {
  id: string;
  /**
   * The owner: the signed-in player's id, or ADMIN_OWNER. When it becomes
   * another one, the page closes this draft. They cannot write over the copy:
   * the server answers 404 for a draft that is not theirs, so without a copy
   * of their own it never loads.
   */
  player: string;
  fetch: typeof fetch;
  store: Store | undefined;
  /** Undefined in a browser without Web Locks: only the `rev` guards then. */
  locks: Pick<LockManager, "request"> | undefined;
  now(): number;
  /** The window: `visibilitychange` bubbles up to it. */
  page: EventTarget;
}): Draft {
  // Taken out of `deps`: the browser's fetch refuses to be called as a method.
  const { id, player, fetch, store, locks, now, page } = deps;
  if (!isCreationId(id)) throw new Error("not a creation id");
  const key = draftKey(id);
  const listeners = new Set<() => void>();
  let state: DraftState = {
    status: "loading",
    loaded: false,
    type: null,
    serverStatus: null,
    title: "",
    titleError: false,
    doc: undefined,
    rev: 0,
    unsent: false,
    other: null,
  };
  let goodTitle = "";
  let sent: string[] = [];
  let edits = 0;
  let firstEdit = 0; // since the last save left
  let lastEdit = 0;
  let lastTry = 0;
  let retryAt = 0; // after a failure; 0: the normal timing
  let failures = 0;

  let written: string | undefined; // this tab's text in the store
  let kept = true; // the last write worked

  let turn = 0; // an answer or a lock asked for in an earlier turn is ignored
  let closed = false;
  let busy: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let release = () => {};

  function set(change: Partial<DraftState>) {
    state = { ...state, ...change };
    for (const listener of [...listeners]) listener();
  }

  const mine = (): Copy => {
    const { rev, doc, type } = state;
    return { rev, title: goodTitle, doc, player, type, sent };
  };
  function keep() {
    const text = JSON.stringify(mine());
    kept = writeText(key, text, store);
    if (kept) written = text;
  }
  /** The server has it all. A tab without locks may have written since. */
  function settle(rev: number) {
    if (readText(key, store) === written) removeText(key, store);
    sent = [];
    set({ status: "saved", rev, unsent: false, other: null });
  }
  function take({ rev, title, doc }: Version) {
    goodTitle = title;
    set({ title, titleError: false, doc });
    settle(rev);
  }

  /** The server's `rev` is not the one the copy is based on. */
  function meet(server: Version) {
    const text = print(server);
    if (text === print(mine())) settle(server.rev);
    else if (sent.includes(fingerprint(text))) {
      // Our own save arrived, only its answer did not.
      sent = [];
      set({ status: "unsaved", rev: server.rev });
      keep();
    } else set({ status: "conflict", other: server });
  }

  function failed(status: "offline" | "signed-out") {
    const pause = Math.min(GAP_MS * 2 ** failures++, MAX_PAUSE_MS);
    retryAt = status === "offline" ? now() + pause : Infinity;
    set({ status });
  }
  function reached() {
    failures = 0;
    retryAt = 0;
  }

  /** Status 0: no answer, or not one of our worker's (they are all JSON). */
  async function call(method: "GET" | "PUT", version?: Version) {
    try {
      const res = await fetch(creationsPath(player, `/${id}`), {
        method,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        ...(version && {
          keepalive: true, // goes on when the page is closed
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(version),
        }),
      });
      return { status: res.status, body: (await res.json()) as unknown };
    } catch {
      return { status: 0, body: undefined };
    }
  }

  async function load() {
    const at = turn;
    // The copy first: what is gone from it by now, the server has. A copy that
    // could not be written is only in this tab's memory.
    const text = readText(key, store);
    const fromMemory = state.unsent && !kept;
    const copy = fromMemory ? mine() : readCopy(text, player);
    const { status, body } = await call("GET");
    if (turn !== at) return;
    const server = readVersion(body);
    const answered = status === 200 && server && isRecord(body);
    if (!answered && status !== 404) {
      return failed(status === 401 ? "signed-out" : "offline");
    }
    reached();
    if (copy) {
      if (!fromMemory) {
        written = text ?? undefined;
        kept = true;
      }
      goodTitle = cleanTitle(copy.title) ?? "";
      sent = copy.sent;
      firstEdit = lastEdit = 0; // due now
      const { rev, doc, type } = copy;
      set({ title: goodTitle, titleError: false, doc, rev, type });
    }
    set({ unsent: copy !== null });
    if (!answered) {
      const loaded = copy !== null;
      return set({ status: "gone", serverStatus: null, loaded });
    }

    const serverStatus = String(body.status);
    set({ type: String(body.type), serverStatus });
    const isDraft = serverStatus === "draft";
    if (!copy) take(server);
    else if (!isDraft) {
      if (print(server) === print(mine())) settle(server.rev);
    } else if (server.rev === copy.rev) set({ status: "unsaved" });
    else meet(server);
    // Last, so that nobody sees it before the document and its status.
    set({ loaded: true, status: isDraft ? state.status : "gone" });
  }

  // Up to the fetch nothing may wait: a page that hides runs no further.
  async function save() {
    const at = turn;
    const edit = edits;
    const { rev, title, doc } = mine();
    const mark = fingerprint(print({ title, doc }));
    if (!sent.includes(mark)) {
      sent = [...sent, mark];
      keep(); // before the request: this tab may not live to see the answer
    }
    firstEdit = 0;
    if (state.status === "unsaved") set({ status: "saving" });
    const { status, body } = await call("PUT", { rev, title, doc });
    if (turn !== at) return;
    lastTry = now();
    const answer = isRecord(body) ? body : {};
    const server = readVersion(body);
    if (status === 200 && typeof answer.rev === "number") {
      reached();
      if (edit === edits) return settle(answer.rev);
      sent = [];
      set({ status: "unsaved", rev: answer.rev });
      keep();
    } else if (status === 409 && answer.error === "stale" && server) {
      reached();
      meet(server);
    } else if (status === 404 || answer.error === "not-draft") {
      set({ status: "gone", serverStatus: null });
    } else if (status === 400) set({ status: "refused" });
    else failed(status === 401 ? "signed-out" : "offline");
  }

  function run(task: () => Promise<void>): Promise<void> {
    clearTimeout(timer);
    const it = task().finally(() => {
      if (busy !== it) return;
      busy = undefined;
      plan();
    });
    busy = it;
    return it;
  }
  const attempt = () => busy ?? run(state.loaded ? save : load);

  function plan() {
    clearTimeout(timer);
    if (busy || closed || STOPPED.includes(state.status)) return;
    if (state.loaded && !state.unsent) return;
    const quiet = Math.min(lastEdit + QUIET_MS, firstEdit + LATEST_MS);
    const due = retryAt || Math.max(quiet, lastTry + GAP_MS);
    if (due < Infinity) timer = setTimeout(attempt, Math.max(0, due - now()));
  }

  async function flush(): Promise<Flushed> {
    for (let tried = false; ; ) {
      const { status, loaded, unsent, rev } = state;
      const failing = status === "offline" || status === "signed-out";
      if (busy) await busy;
      else if (STOPPED.includes(status) || (closed && !loaded))
        return { ok: false, why: status };
      else if (loaded && !unsent) return { ok: true, rev };
      else if (tried && failing) return { ok: false, why: status };
      else {
        tried = true;
        await attempt();
      }
    }
  }

  /** Resolves when this tab has the lock, or there is none to be had. */
  const takeLock = (at: number) =>
    new Promise<void>((go) => {
      if (!locks) return go();
      locks
        .request(key, { steal: true }, () => {
          go();
          if (turn !== at) return;
          return new Promise<void>((free) => {
            release = free;
          });
        })
        .catch((e: unknown) => {
          // Any other error: this browser gives no lock, go on without one.
          if (turn === at && isRecord(e) && e.name === "AbortError") {
            turn++;
            clearTimeout(timer);
            set({ status: "elsewhere" });
          }
          go();
        });
    });

  function open() {
    const at = ++turn;
    reached();
    set({ status: "loading", loaded: false, other: null });
    run(async () => {
      await takeLock(at);
      if (turn === at) await load();
    });
  }

  const events: Record<string, (e: Event) => void> = {
    pagehide: () => void flush(),
    // Hidden: a phone may end the page without a page hide. Shown again: the
    // player may have signed in in another tab.
    visibilitychange: () => void flush(),
    online() {
      if (state.status === "offline") attempt();
    },
    // Back from the back/forward cache. The browser may have dropped the lock
    // or the answer meanwhile, and another tab may have edited: start over.
    pageshow(e) {
      if ((e as PageTransitionEvent).persisted) open();
    },
  };
  for (const [type, on] of Object.entries(events)) {
    page.addEventListener(type, on);
  }

  async function end() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    for (const [type, on] of Object.entries(events)) {
      page.removeEventListener(type, on);
    }
    // The lock is held until then: the answer still changes the copy.
    if (state.loaded && state.unsent) await flush();
    turn++;
    release();
  }

  open();
  return {
    state: () => state,
    toSave: () => ({ title: goodTitle, doc: state.doc }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    edit(change) {
      if (closed || !state.loaded || state.status === "elsewhere") return;
      const { title = state.title } = change;
      const clean = cleanTitle(title);
      const titleError = clean === null;
      const hasDoc = "doc" in change;
      if (!hasDoc && (titleError || clean === goodTitle)) {
        return set({ title, titleError }); // nothing to save
      }
      goodTitle = clean ?? goodTitle;
      edits++;
      lastEdit = now();
      firstEdit ||= lastEdit;
      const { status } = state;
      // Not when offline: the pauses between the tries go on growing.
      if (status === "signed-out") retryAt = 0;
      set({
        title,
        titleError,
        doc: hasDoc ? change.doc : state.doc,
        unsent: true,
        status: status === "saved" ? "unsaved" : status,
      });
      keep();
      plan();
    },

    flush: async () =>
      closed ? { ok: false, why: state.status } : await flush(),

    keepMine() {
      if (closed || state.status !== "conflict" || !state.other) return;
      sent = [];
      set({ status: "unsaved", rev: state.other.rev, other: null });
      keep();
      attempt();
    },
    useOther() {
      if (closed || state.status !== "conflict" || !state.other) return;
      take(state.other);
    },
    editHere() {
      if (!closed && state.status === "elsewhere") open();
    },

    close() {
      const done = end();
      const all = Promise.all([closing, done]).then(() => {
        if (closing === all) closing = undefined;
      });
      closing = all;
      return done;
    },
  };
}
