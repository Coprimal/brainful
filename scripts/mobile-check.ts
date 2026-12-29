/// <reference lib="dom" />
// `pnpm mobile:check`: opens every type's first and last level, the site's
// pages and what is behind a click (dialogs, the editors, an IQ test) in the
// Chrome of this Mac, at phone, tablet and desktop sizes, and says what does
// not fit, overflows, or is too small for a finger. Needs a dev server without
// admin mode (BRAINFUL_ADMIN=0). A failing row is one line, `RULE viewport
// target detail`; one that only informs starts with "info".
// Exit 1: a row fails. Exit 2: nothing can be said, the flags, the server or a
// page is not as it must be.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  request,
  type ServerResponse,
} from "node:http";
import {
  type AddressInfo,
  setDefaultAutoSelectFamilyAttemptTimeout,
} from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  type Browser,
  type BrowserContext,
  chromium,
  type Locator,
  type Page,
  type Request,
} from "playwright-core";
import { utcDay } from "../src/core/day.ts";
import { registry } from "../src/core/registry.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, ".cloudflare/mobile-check");
const BASELINE = join(OUT, "desktop.json");

const PARTS = ["levels", "pages", "states"] as const;
const LOCALES = ["en-US", "vi-VN"] as const;
type Locale = (typeof LOCALES)[number];

// ---- what is measured ------------------------------------------------------

/**
 * CSS px, as a browser shows them with its bars. "full": a level fits there;
 * "soft": it can be played and scrolled; "sideways": it never overflows.
 */
type Viewport = {
  name: string;
  w: number;
  h: number;
  kind: "full" | "soft" | "sideways" | "desktop";
  /** Held upright, with the toolbar fixed at the bottom. */
  phone?: true;
};

const VIEWPORTS: readonly Viewport[] = [
  { name: "360x640", w: 360, h: 640, kind: "full", phone: true },
  { name: "390x664", w: 390, h: 664, kind: "full", phone: true },
  { name: "768x954", w: 768, h: 954, kind: "full" },
  { name: "1024x698", w: 1024, h: 698, kind: "full" },
  { name: "375x553", w: 375, h: 553, kind: "soft", phone: true },
  { name: "320x568", w: 320, h: 568, kind: "soft", phone: true },
  { name: "844x390", w: 844, h: 390, kind: "sideways" },
  { name: "1280x800", w: 1280, h: 800, kind: "desktop" },
];
const DESKTOP = VIEWPORTS[VIEWPORTS.length - 1];

type Target = {
  /** As the rows name it: "<type>:<level>", or a page's path. */
  name: string;
  path: string;
  isLevel: boolean;
  /** TIP taps here: one 3D level, and the leaderboards. */
  hasTips?: boolean;
};

const PAGES = [
  "/",
  `/type/${Object.keys(registry)[0]}`,
  "/daily",
  "/archive",
  "/leaderboards",
  "/shop",
  "/create",
  "/iq",
  "/doors",
  "/doors/1",
  "/profile",
  "/about",
  "/privacy",
  "/admin",
  "/styleguide",
];

/** Where each rule is judged, in the order they run: TAP moves the page. */
const RULES = {
  OVERFLOW: () => true,
  FIT: (v: Viewport, t: Target) => t.isLevel && v !== DESKTOP,
  TRAP: (v: Viewport, t: Target) => t.isLevel && !!v.phone,
  RATIO: (_: Viewport, t: Target) => t.isLevel,
  SLACK: (v: Viewport, t: Target) => t.isLevel && v.kind === "full",
  FOLLOW: (v: Viewport, t: Target) =>
    t.isLevel && (v.kind === "full" || v.kind === "soft"),
  CELL: (v: Viewport, t: Target) => t.isLevel && v !== DESKTOP,
  DESKTOP: (v: Viewport) => v === DESKTOP,
  TIP: (v: Viewport, t: Target) => !!t.hasTips && v !== DESKTOP,
  TAP: (v: Viewport, t: Target) =>
    v.kind === "full" && t.path !== "/admin" && t.path !== "/styleguide",
};
type Rule = keyof typeof RULES;
const RULE_NAMES = Object.keys(RULES) as Rule[];
/** Also judged in Vietnamese, whose prompts are longer. */
const LONG_PROMPT: readonly Rule[] = ["FIT", "TRAP", "SLACK"];

// ---- flags -----------------------------------------------------------------

const USAGE = `Usage:
  pnpm mobile:check [--only <RULES>] [--types <a,b>] [--viewports <WxH,...>]
                    [--part levels|pages|states] [--locale <one>]
                    [--force-cap <px>] [--url <base>]
  pnpm mobile:check --baseline [--url <base>]

Rules: ${RULE_NAMES.join(", ")}
Viewports: ${VIEWPORTS.map((v) => v.name).join(", ")}
Locales: ${LOCALES.join(", ")}. A list is separated by commas.`;

/** A page did not do what it must: the sweep stops, a state is not reached. */
class Blocked extends Error {}

/** Nothing can be measured. Playwright closes its Chrome as the process ends. */
function stop(message: string): never {
  console.error(`mobile:check: ${message}`);
  process.exit(2);
}

/** The names in a list flag; undefined without the flag. */
function names<T extends string>(
  flag: string,
  value: string | undefined,
  known: readonly T[],
): T[] | undefined {
  if (value === undefined) return undefined;
  return value.split(",").map((given) => {
    const found = known.find((name) => name === given.trim());
    if (!found) throw new Error(`--${flag}: unknown "${given}"`);
    return found;
  });
}

function options() {
  try {
    const { values } = parseArgs({
      options: {
        only: { type: "string" },
        types: { type: "string" },
        viewports: { type: "string" },
        part: { type: "string" },
        locale: { type: "string" },
        "force-cap": { type: "string" },
        url: { type: "string", default: "http://localhost:5176" },
        baseline: { type: "boolean", default: false },
      },
    });
    const { url, baseline } = values;
    const extra = Object.keys(values).find(
      (flag) => flag !== "baseline" && flag !== "url",
    );
    // Half a baseline would hide what moved in the other half.
    if (baseline && extra) throw new Error(`--baseline takes no --${extra}`);
    if (new URL(url).protocol !== "http:") {
      throw new Error("--url takes the http address of a local server");
    }
    const cap = values["force-cap"];
    if (cap !== undefined && !/^[1-9]\d{0,5}$/.test(cap)) {
      throw new Error("--force-cap takes a whole number of px");
    }
    const viewports = names(
      "viewports",
      values.viewports,
      VIEWPORTS.map((v) => v.name),
    );
    const types = names("types", values.types, Object.keys(registry));
    return {
      base: new URL(url).origin,
      baseline,
      rules: baseline
        ? (["DESKTOP"] as Rule[])
        : (names("only", values.only, RULE_NAMES) ?? RULE_NAMES),
      viewports: VIEWPORTS.filter((v) => viewports?.includes(v.name) ?? true),
      types: types ?? Object.keys(registry),
      // A run that names types is about their levels.
      parts:
        names("part", values.part, PARTS) ??
        (types ? ["levels"] : baseline ? ["levels", "pages"] : PARTS),
      locale: names("locale", values.locale, LOCALES)?.[0],
      cap: cap === undefined ? undefined : Number(cap),
    };
  } catch (e) {
    console.error(`mobile:check: ${(e as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }
}
const flags = options();
// By the port alone, before any request: it is the owner's own dev server.
if (new URL(flags.base).port === "5173") {
  stop("port 5173 is the owner's dev server: start one on another port");
}

// "localhost" is two addresses, and the server listens at one of them. By
// default node gives the first one up after 250 ms, too soon on a busy Mac.
setDefaultAutoSelectFamilyAttemptTimeout(10_000);

// ---- the API's limit -------------------------------------------------------

// All local requests share one limit, 200 calls in 60 s (cloudflare.config.ts).
// The file holds when each call was sent, so that a run right after another
// one, or beside it, counts those calls too.
const CALLS = join(OUT, "calls.txt");
const MOST_CALLS = 150;
const WINDOW_MS = 60_000;
/** A page gives up on a call after 15 s (src/client/api.ts). */
const LATE_MS = 10_000;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** When the calls of the last 60 s were sent. */
function recentCalls(): number[] {
  const text = existsSync(CALLS) ? readFileSync(CALLS, "utf8") : "";
  const times = text.split("\n").map(Number);
  return times.filter((at) => at > Date.now() - WINDOW_MS);
}

let sent = 0;
let lastTurn: Promise<void> = Promise.resolve();
/** Waits until one more call may be sent, and counts it. */
function callTurn(): Promise<void> {
  lastTurn = lastTurn.then(async () => {
    for (;;) {
      const recent = recentCalls();
      if (recent.length === 0) writeFileSync(CALLS, "");
      if (recent.length < MOST_CALLS) break;
      const next = recent[recent.length - MOST_CALLS] + WINDOW_MS;
      await sleep(next + 5 - Date.now());
    }
    appendFileSync(CALLS, `${Date.now()}\n`);
    sent++;
  });
  return lastTurn;
}

const isApi = (url: string) => new URL(url).pathname.startsWith("/api/");

function refuseLimit(url: string, status: number) {
  if (status !== 429 || !isApi(url)) return;
  stop(`the server answered 429 (too many calls) to ${url}`);
}

// ---- between Chrome and the server -----------------------------------------

// Every request of every page comes through here, a proxy of our own. Not
// `page.route`: that turns Chrome's cache off, with some 500 files a load on
// the dev site, and it never sees the call a page sends while it is closed
// (/api/plays), which the server counts all the same. The dev server's socket
// finds no way through, so an edit reloads no page while it is measured.

/** Counters the page fires and forgets: a check is no visit and no play. */
const COUNTERS = ["/api/visits", "/api/plays"];

type Answer = { status: number; headers: OutgoingHttpHeaders; body: Buffer };
/** The good answers to a guest, also those on their way to another page. */
const answers = new Map<string, Promise<Answer>>();

/** Passes a request on to the server, a call when its turn comes. */
async function send(req: IncomingMessage, url: string): Promise<Answer> {
  if (isApi(url)) await callTurn();
  const answer = await new Promise<Answer>((done, fail) => {
    const { "proxy-connection": _, ...headers } = req.headers;
    const { method } = req;
    const out = request(url, { method, headers, agent: false }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (part) => parts.push(part));
      res.on("error", fail);
      res.on("end", () => {
        const { "transfer-encoding": _, connection, ...rest } = res.headers;
        const status = res.statusCode ?? 502;
        done({ status, headers: rest, body: Buffer.concat(parts) });
      });
    });
    out.on("error", fail);
    // A page may have given up on a call that had to wait: others still want it.
    if (method === "GET") out.end();
    else req.pipe(out);
  }).catch((e: NodeJS.ErrnoException) =>
    stop(`no answer to ${url}: ${e.message || e.code}`),
  );
  refuseLimit(url, answer.status);
  // A file stays as it is for a run; a page and the data are asked for anew.
  const isPage = /^text\/html/.test(String(answer.headers["content-type"]));
  answer.headers["cache-control"] =
    isApi(url) || isPage || answer.status !== 200
      ? "no-store"
      : "max-age=86400, immutable";
  return answer;
}

async function proxy(req: IncomingMessage, res: ServerResponse) {
  const url = req.url ?? "";
  // Chrome's own errands.
  if (!url.startsWith(`${flags.base}/`)) return res.writeHead(403).end();
  if (req.method === "POST" && COUNTERS.includes(new URL(url).pathname)) {
    return res.writeHead(204).end();
  }
  // Signed in, the answers are the player's own.
  const isShared = req.method === "GET" && !req.headers.cookie;
  // Vite answers with the CSS itself or a script of it, by what is accepted.
  const key = `${req.headers.accept} ${url}`;
  const asked = (isShared && answers.get(key)) || send(req, url);
  if (isShared) answers.set(key, asked);
  const { status, headers, body } = await asked;
  if (status !== 200) answers.delete(key);
  res.writeHead(status, headers).end(body);
}

/** The proxy's address; it ends with the process. */
async function startProxy(): Promise<string> {
  const server = createServer((req, res) => void proxy(req, res));
  server.on("connect", (_, socket) => socket.destroy());
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  server.unref();
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

// ---- tabs ------------------------------------------------------------------

/** One page of a browser context of its own: a visitor who was never here. */
type Tab = {
  page: Page;
  context: BrowserContext;
  /** Its requests without an answer yet, and when they were sent. */
  pending: Map<Request, number>;
  /** An answer came so late that the page may have given up on it. */
  isLate: boolean;
};

async function openTab(
  browser: Browser,
  isTouch: boolean,
  locale: Locale,
): Promise<Tab> {
  const context = await browser.newContext({
    locale,
    reducedMotion: "reduce",
    ...(isTouch
      ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : {}),
  });
  await context.addInitScript(`window.mobileCheck = (${pageTools})()`);
  const page = await context.newPage();
  const tab: Tab = { page, context, pending: new Map(), isLate: false };
  context.on("response", (res) => refuseLimit(res.url(), res.status()));
  const over = (req: Request) => {
    const from = tab.pending.get(req) ?? Date.now();
    if (isApi(req.url()) && Date.now() - from > LATE_MS) tab.isLate = true;
    tab.pending.delete(req);
  };
  page.on("request", (req) => tab.pending.set(req, Date.now()));
  page.on("requestfinished", over);
  page.on("requestfailed", over);
  return tab;
}

const LOAD_MS = 30_000;

/** Until every request is answered and nothing moves any more. */
async function settle({ page, pending }: Tab) {
  const end = Date.now() + LOAD_MS;
  do {
    while (pending.size > 0) {
      if (Date.now() > end) {
        throw new Blocked(`no answer to ${[...pending.keys()][0].url()}`);
      }
      await sleep(10);
    }
    await page.evaluate(() => window.mobileCheck.still());
  } while (pending.size > 0);
}

const firstLine = (e: unknown) => (e as Error).message.split("\n")[0];

let loads = 0;
/** Always a fresh load: a page that is only resized is not one at load. */
async function load(
  tab: Tab,
  target: Pick<Target, "path" | "isLevel">,
  { w, h, name }: Viewport,
) {
  const { page, pending } = tab;
  await page.setViewportSize({ width: w, height: h });
  for (let tries = 1; ; tries++) {
    pending.clear();
    tab.isLate = false;
    loads++;
    try {
      await page.goto(flags.base + target.path, {
        waitUntil: "domcontentloaded",
        timeout: LOAD_MS,
      });
      await page.waitForFunction(
        (isLevel) => window.mobileCheck.ready(isLevel),
        target.isLevel,
        { timeout: LOAD_MS },
      );
      await settle(tab);
      if (!tab.isLate) return;
    } catch (e) {
      // Late calls are answered by now, or soon: the next load has them.
      if (tries >= 3 && !tab.isLate) {
        const why = firstLine(e);
        throw new Blocked(`${target.path} did not load at ${name}: ${why}`);
      }
    }
    if (tries >= 10) {
      throw new Blocked(`${target.path} never got its data at ${name}`);
    }
  }
}

async function closeDialog(tab: Tab, target: Pick<Target, "path">) {
  await tab.page.keyboard.press("Escape");
  await tab.page
    .waitForFunction(() => !window.mobileCheck.dialog(), null, {
      timeout: 5000,
    })
    .catch(() => {
      throw new Blocked(`${target.path}: Escape does not close its dialog`);
    });
  await settle(tab);
}

// ---- in the page -----------------------------------------------------------

declare global {
  interface Window {
    mobileCheck: ReturnType<typeof pageTools>;
  }
}

/** What stays the same element on two loads of a level: its place in the tree. */
type Way = number[];
type Frame = { name: string; frame: Way; board: Way };

/**
 * Runs in every page, before its own scripts: `window.mobileCheck` measures and
 * the rules below judge. Sent as text, so it uses nothing from outside itself.
 */
function pageTools() {
  const one = (selector: string) => document.querySelector(selector);
  const all = (selector: string, root: ParentNode = document) => [
    ...root.querySelectorAll<HTMLElement | SVGElement>(selector),
  ];
  const box = (el: Element) => el.getBoundingClientRect();
  const width = (el: Element) => box(el).width;

  /** "a.shell__type"; without a class of its own, ".guide-tabs button". */
  const name = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (el.classList.length > 0) {
      return [tag, ...[...el.classList].slice(0, 2)].join(".");
    }
    const near = el.parentElement?.closest('[class]:not([class=""])');
    return near ? `.${near.classList[0]} ${tag}` : tag;
  };
  const shown = (el: Element) => {
    const { display, visibility } = getComputedStyle(el);
    const { width, height } = box(el);
    return (
      display !== "none" && visibility !== "hidden" && width > 0 && height > 0
    );
  };

  // -- waiting

  /** The board of a level, or a page, without anything that stands in for it. */
  const ready = (isLevel: boolean) =>
    !!one(isLevel ? ".shell__board > *" : "main.page > *") && !isWaiting();
  const isWaiting = () => all(".skel, .skel-level, .wait").some(shown);

  /** It shows and nothing lies over it: an open dialog has to hold it. */
  const sees = (selector: string) => {
    const layer = topLayer();
    return (
      all(selector).some((el) => shown(el) && (!layer || layer.contains(el))) &&
      !isWaiting()
    );
  };

  /** Until three frames in a row show every box in the same place. */
  const still = async () => {
    await document.fonts.ready;
    const look = () => {
      const boxes = all("*:not(svg *)", document.body).map((el) => {
        const { x, y, width, height } = box(el);
        return `${x},${y},${width},${height}`;
      });
      return boxes.join(" ");
    };
    let last = look();
    for (let same = 0, n = 0; same < 3 && n < 120; n++) {
      await new Promise((done) => requestAnimationFrame(done));
      const now = look();
      same = now === last ? same + 1 : 0;
      last = now;
    }
  };

  // -- layers

  const dialog = () => all('[aria-modal="true"]').some(shown);
  /** What lies on top; the avatar picker's panel floats over its dialog. */
  const topLayer = () =>
    all('[aria-modal="true"], .picker__panel').filter(shown).at(-1);

  // -- OVERFLOW

  /** `w` is the asked width: a page that overflows makes `innerWidth` wider. */
  const overflow = (w: number) => {
    const clipped = (el: Element) => {
      let up = el.parentElement;
      for (; up && up !== document.body; up = up.parentElement) {
        if (getComputedStyle(up).overflowX !== "visible") return true;
      }
      return false;
    };
    const wide = new Set<Element>();
    const out: string[] = [];
    for (const el of all("*", document.body)) {
      const { left, right } = box(el);
      if ((left >= -1 && right <= w + 1) || !shown(el)) continue;
      wide.add(el);
      // The outermost one says it for all that is inside it.
      if (el.parentElement && wide.has(el.parentElement)) continue;
      if (!clipped(el)) {
        out.push(
          `${name(el)} from ${Math.round(left)} to ${Math.round(right)}`,
        );
      }
    }
    return { page: document.documentElement.scrollWidth, out };
  };

  /** What of an open dialog no finger can bring on screen, if anything. */
  const unreachable = (h: number) => {
    const layer = topLayer();
    if (!layer) return;
    const scrolls = (el: Element) =>
      /auto|scroll/.test(getComputedStyle(el).overflowY) &&
      el.scrollHeight > el.clientHeight + 1;
    const { top, bottom } = box(layer);
    if (top < -1 || bottom > h + 1) {
      let up = layer.parentElement;
      while (up && !scrolls(up)) up = up.parentElement;
      if (up) return;
      return `${name(layer)} from ${Math.round(top)} to ${Math.round(bottom)} on a screen of ${h} px, and nothing around it scrolls`;
    }
    const hidden = layer.scrollHeight - layer.clientHeight;
    if (hidden <= 1 || [layer, ...all("*", layer)].some(scrolls)) return;
    return `${name(layer)} hides ${hidden} px of its height, and nothing in it scrolls`;
  };

  // -- the play area

  /** Its end must not lie under this: the fixed toolbar, or the fold. */
  const line = (h: number) => {
    // The IQ test's own line lies over its toolbar, both fixed.
    const actions = one(".iq__say") ?? one(".shell__actions");
    if (actions && getComputedStyle(actions).position === "fixed") {
      return { y: box(actions).top, isToolbar: true };
    }
    const foot = one(".site-footer");
    const isStuck = foot && getComputedStyle(foot).position === "sticky";
    return { y: h - (isStuck ? box(foot).height : 0), isToolbar: false };
  };

  const playArea = (w: number, h: number) => {
    scrollTo(0, 0);
    const area = one(".shell__board") as Element;
    const { top, bottom } = box(area);
    const { y, isToolbar } = line(h);
    const actions = one(".shell__actions");
    const end = isToolbar || !actions ? bottom : box(actions).bottom;
    const noScroll = [area, ...all("*", area)].find((el) => {
      const { width, height } = box(el);
      return (
        getComputedStyle(el).touchAction === "none" &&
        Math.round(width) >= w - 48 &&
        height >= 0.6 * (y - top) &&
        shown(el)
      );
    });
    return {
      /** How far it reaches under the line, in px. */
      cut: bottom - y,
      /** Left above the line, under everything that must stay over it. */
      free: y - end,
      /** A board that leaves a finger no place to start a scroll. */
      trap: noScroll && `${name(noScroll)} ${size(noScroll)}`,
      boards: fits().length,
    };
  };
  const size = (el: Element) =>
    `${Math.round(width(el))}x${Math.round(box(el).height)}`;

  // -- boards that follow the room

  const fits = () => all(".shell__board [data-fit]");
  /** The board of a level, also of one that does not follow the room. */
  const mainBoard = () =>
    all(".shell__board .iso__stage")[0] ?? all(".shell__board svg.bf-grid")[0];

  let forced: { own: string; capped: string } | undefined;
  /** `--force-cap`: marks the board, never wider than it is by itself. */
  const forceCap = async (px: number) => {
    const board = mainBoard();
    if (!board) return;
    const { maxWidth } = getComputedStyle(board);
    forced = {
      own: board.style.maxWidth,
      capped: maxWidth === "none" ? `${px}px` : `min(${maxWidth}, ${px}px)`,
    };
    board.setAttribute("data-fit", "");
    await setState("load");
  };

  type State = "load" | "free" | "floor";
  /** As the page is, as if the room had no end, or as if there were none. */
  const setState = async (state: State) => {
    const area = one(".shell__board") as HTMLElement;
    if (forced) {
      const { own, capped } = forced;
      for (const el of fits()) {
        el.style.maxWidth = state === "free" ? own : capped;
      }
    } else if (state === "load") area.style.removeProperty("--fit-h");
    else {
      area.style.setProperty("--fit-h", state === "free" ? "100000px" : "0px");
    }
    await still();
  };

  /** Every `[data-fit]` board's width in each state, and its frames' too. */
  const boards = async (frames: Frame[]) => {
    const at = (way: Way) => {
      let el = one(".shell__board");
      for (const n of way) el = el?.children[n] ?? null;
      return el;
    };
    const pair = ({ frame, board, name: called }: Frame) => {
      const [outer, inner] = [at(frame), at(board)];
      return outer && name(outer) === called && inner?.matches("[data-fit]")
        ? { name: called, frame: width(outer), board: width(inner) }
        : null;
    };
    const look = async (state: State) => {
      await setState(state);
      return { boards: fits().map(width), frames: frames.map(pair) };
    };
    const now = await look("load");
    const free = await look("free");
    // A forced cap has no floor.
    const floor = forced ? null : await look("floor");
    await setState("load");
    return { names: fits().map(name), now, free, floor };
  };

  /**
   * What a view sized in JS from its board's width: every ancestor at most
   * 16 px wider. Asked on a desktop, where a board is narrower than its column.
   */
  const frames = async () => {
    await setState("free");
    const area = one(".shell__board") as Element;
    const way = (el: Element): Way => {
      const up = el.parentElement;
      if (el === area || !up) return [];
      return [...way(up), [...up.children].indexOf(el)];
    };
    const found: Frame[] = [];
    for (const board of fits()) {
      let up = board.parentElement;
      for (; up && up !== area; up = up.parentElement) {
        if (width(up) > width(board) + 16) continue;
        found.push({ name: name(up), frame: way(up), board: way(board) });
      }
    }
    await setState("load");
    return found;
  };

  /** A box of another shape than the viewBox takes a tap to another cell. */
  const ratios = () =>
    fits().flatMap((board) => {
      const svg = (board.matches("svg") ? board : board.querySelector("svg")) as
        | SVGSVGElement
        | undefined;
      const view = svg?.viewBox.baseVal;
      if (!svg || !view?.width) return [];
      const { width, height } = box(svg);
      const asked = (width * view.height) / view.width;
      return [{ name: name(svg), width, height, asked }];
    });

  /** The px per cell of each grid; a scene's units are no cells, about 1 px. */
  const cells = () =>
    all(".shell__board svg.bf-grid")
      .filter(shown)
      .map((svg) => width(svg) / (svg as SVGSVGElement).viewBox.baseVal.width)
      .filter((px) => px >= 5);

  // -- DESKTOP

  const places = () => {
    scrollTo(0, 0);
    const parts = {
      ".topbar": one(".topbar"),
      ".shell__bar": one(".shell__bar"),
      ".shell__board": one(".shell__board"),
      board: mainBoard(),
      ".shell__actions": one(".shell__actions"),
    };
    const found: Record<string, number[]> = {
      "the page's height": [document.documentElement.scrollHeight],
    };
    for (const [part, el] of Object.entries(parts)) {
      if (!el) continue;
      const { x, y, width, height } = box(el);
      found[part] = [x, y, width, height].map((n) => Math.round(n * 10) / 10);
    }
    return found;
  };

  // -- TIP

  /** The box of the bubble that an element's `::before` shows now, if any. */
  const bubble = (el: Element) => {
    const css = getComputedStyle(el, "::before");
    const px = (value: string) => Number.parseFloat(value) || 0;
    if (/^(none|normal)$/.test(css.content) || css.display === "none") {
      return null;
    }
    if (css.visibility === "hidden" || Number(css.opacity) < 0.99) return null;
    let [w, h] = [px(css.width), px(css.height)];
    if (css.boxSizing !== "border-box") {
      w += px(css.paddingLeft) + px(css.paddingRight);
      w += px(css.borderLeftWidth) + px(css.borderRightWidth);
      h += px(css.paddingTop) + px(css.paddingBottom);
      h += px(css.borderTopWidth) + px(css.borderBottomWidth);
    }
    if (w < 1 || h < 1) return null;
    // A pseudo-element has no box to ask for: it lies `left` and `top` from
    // its element's padding box, moved by its margins and transforms.
    const { left, top } = box(el);
    const { e, f } = new DOMMatrix(css.transform);
    const [across, down] = `${css.translate} 0px`.split(" ");
    const part = (value: string, whole: number) =>
      value.endsWith("%") ? (px(value) / 100) * whole : px(value);
    return {
      x:
        left +
        el.clientLeft +
        px(css.left) +
        px(css.marginLeft) +
        e +
        part(across, w),
      y:
        top +
        el.clientTop +
        px(css.top) +
        px(css.marginTop) +
        f +
        part(down, h),
      w,
      h,
    };
  };

  // -- TAP

  const CONTROLS =
    "button, a[href], input, select, textarea, summary, label.switch, [role=button], [role=tab], [role=menuitem]";
  /** Links in running text, what nobody can tap, and the cells of a grid. */
  const NO_TARGET =
    '[inert] *, [inert], [aria-hidden="true"] *, [aria-hidden="true"], .sr-only *, .sr-only, p a, label.switch input, .bf-cell, .mv-cell';
  const REGIONS =
    ".topbar, .shell__bar, .shell__board, .shell__actions, .site-footer, .picker__panel, [aria-modal]";

  /** The controls without 40 x 40 px of their own under a finger. */
  const smallTargets = (w: number, h: number) => {
    const isOwn = (el: Element, x: number, y: number) => {
      const hit = document.elementFromPoint(x, y);
      if (!hit) return false;
      // Also its `::after`, which is how a small button gets a larger area.
      return el.contains(hit) || hit.closest("label")?.control === el;
    };
    /** Nine points strictly inside the window of 40 px around (x, y). */
    const isWindow = (el: Element, x: number, y: number) =>
      x >= 20 &&
      y >= 20 &&
      x <= w - 20 &&
      y <= h - 20 &&
      isOwn(el, x, y) &&
      [10, 19].every(
        (d) =>
          isOwn(el, x - d, y) &&
          isOwn(el, x + d, y) &&
          isOwn(el, x, y - d) &&
          isOwn(el, x, y + d),
      );
    /**
     * The window's centres along one side, as long as it overlaps the box:
     * the box's own, 2 px on, 2 px back, ..., then flush with the screen's
     * edges, where an area of exactly 40 px has room for no other.
     */
    const centres = (start: number, length: number, screen: number) => {
      const own = start + length / 2;
      const all = [own];
      for (let d = 2; d < length / 2 + 20; d += 2) all.push(own + d, own - d);
      for (const edge of [20, screen - 20]) {
        if (Math.abs(edge - own) < length / 2 + 20) all.push(edge);
      }
      return all;
    };
    const small = all(CONTROLS, topLayer() ?? document).filter((el) => {
      if (!shown(el) || el.matches(NO_TARGET)) return false;
      // Also when it is on screen: no bar lies over it by chance.
      el.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant",
      });
      const { left, top, width, height } = box(el);
      const across = centres(left, width, w);
      return !centres(top, height, h).some((y) =>
        across.some((x) => isWindow(el, x, y)),
      );
    });
    const found = small.map((el) => {
      const region = el.parentElement?.closest(REGIONS);
      const text = el.getAttribute("aria-label") || el.textContent || "";
      return {
        name: name(el) + (region ? ` in .${region.classList[0]}` : ""),
        size: size(el),
        text: text.trim().slice(0, 24),
      };
    });
    scrollTo(0, 0);
    return found;
  };

  return {
    ready,
    sees,
    still,
    dialog,
    overflow,
    unreachable,
    playArea,
    forceCap,
    boards,
    frames,
    ratios,
    cells,
    places,
    bubble,
    smallTargets,
  };
}

// ---- the rules -------------------------------------------------------------

type Row = { rule: Rule; isInfo: boolean; text: string };
type Place = ReturnType<ReturnType<typeof pageTools>["places"]>;
type Baseline = { commit: string; day: string; places: Record<string, Place> };

const today = utcDay(Date.now());
let baseline: Baseline | undefined;
/** What `--baseline` writes. */
const placesNow: Record<string, Place> = {};

const px = (n: number) => `${Math.round(n * 10) / 10} px`;

/** One load of a target, and what the rules need to know about it. */
type Visit = {
  tab: Tab;
  target: Target;
  viewport: Viewport;
  has(rule: Rule): boolean;
  /** Its boards' frames, found on a desktop. */
  frames(): Promise<Frame[]>;
  /** Drawn at random: FIT and RATIO only inform, and FIT always says how it is. */
  isRandom?: boolean;
  /** A row; `isInfo`: it never fails the run. */
  add(rule: Rule, detail: string, isInfo?: boolean): void;
};

async function overflowRule({ tab, viewport: { w }, add }: Visit) {
  const { page, out } = await tab.page.evaluate(
    (w) => window.mobileCheck.overflow(w),
    w,
  );
  if (page > w) add("OVERFLOW", `the page is ${page} px wide`);
  for (const el of out) add("OVERFLOW", el);
}

/** FIT, TRAP, SLACK and FOLLOW: what the room does to the play area. */
async function roomRules(visit: Visit) {
  const { tab, viewport, has, frames, isRandom, add } = visit;
  const { page } = tab;
  const { w, h, kind } = viewport;
  const area = await page.evaluate(
    ([w, h]) => window.mobileCheck.playArea(w, h),
    [w, h],
  );
  // Without a board that follows the room there is only one state.
  const isFollowing = area.boards > 0 && has("FOLLOW");
  const states =
    area.boards > 0 && (has("FIT") || has("SLACK") || isFollowing)
      ? await page.evaluate(
          (frames) => window.mobileCheck.boards(frames),
          isFollowing ? await frames() : [],
        )
      : undefined;

  // Sub-pixel layout: 1 px is no difference.
  const isCut = area.cut > 1;
  const isTrap = isCut && area.trap !== undefined;
  if (has("FIT") && (isCut || isRandom)) {
    // It fits all the same with every board at its floor, if a finger can
    // scroll to the rest.
    const isAtFloor = !!states?.floor?.boards.every(
      (floor, i) => Math.abs(states.now.boards[i] - floor) <= 1,
    );
    const isInfo = kind !== "full" || !!isRandom;
    if (isInfo || !isAtFloor || isTrap) {
      const where = area.boards === 0 ? "" : isAtFloor ? ", at its floor" : "";
      const side = area.cut > 0 ? "under" : "above";
      const far = px(Math.abs(area.cut));
      add("FIT", `${far} ${side} the line${where}`, isInfo);
    }
  }
  if (has("TRAP") && isTrap) {
    add("TRAP", `${area.trap} leaves no place to start a scroll`);
  }
  if (!states) return;
  const { names, now, free } = states;
  if (has("SLACK") && area.free > 24) {
    now.boards.forEach((width, i) => {
      if (free.boards[i] - width <= 1) return;
      add(
        "SLACK",
        `${names[i]} ${px(width)} wide, ${px(free.boards[i])} without the cap, while ${px(area.free)} are free`,
      );
    });
  }
  if (!isFollowing) return;
  now.frames.forEach((capped, i) => {
    const open = free.frames[i];
    if (!capped || !open) return;
    const drift = capped.frame - capped.board - (open.frame - open.board);
    if (Math.abs(drift) <= 2) return;
    add(
      "FOLLOW",
      `${capped.name} ${px(capped.frame)} wide, its board ${px(capped.board)} (without the cap ${px(open.frame)} and ${px(open.board)})`,
    );
  });
}

async function ratioRule({ tab, isRandom, add }: Visit) {
  const boards = await tab.page.evaluate(() => window.mobileCheck.ratios());
  for (const { name, width, height, asked } of boards) {
    if (Math.abs(height - asked) <= 1) continue;
    add(
      "RATIO",
      `${name} ${px(width)} wide and ${px(height)} tall, its viewBox asks for ${px(asked)}`,
      isRandom,
    );
  }
}

async function cellRule({ tab, add }: Visit) {
  const cells = await tab.page.evaluate(() => window.mobileCheck.cells());
  for (const cell of cells)
    if (cell < 30) add("CELL", `${px(cell)} a cell`, true);
}

async function desktopRule({ tab, target, add }: Visit) {
  const now = await tab.page.evaluate(() => window.mobileCheck.places());
  placesNow[target.name] = now;
  if (!baseline) return;
  // A page may follow the date; a level never does.
  const isInfo = !target.isLevel && baseline.day !== today;
  const then = baseline.places[target.name];
  if (!then) return add("DESKTOP", "is not in the baseline", isInfo);
  for (const part of new Set([...Object.keys(then), ...Object.keys(now)])) {
    const [a, b] = [then[part], now[part]];
    if (a && b && a.every((n, i) => Math.abs(n - b[i]) <= 1)) continue;
    const said = (place?: number[]) => place?.join(" ") ?? "nothing";
    add("DESKTOP", `${part} is ${said(b)}, was ${said(a)}`, isInfo);
  }
}

const IN_CONTROL = ":is(a, button, label, input, [role=button])";
const FREE_TIP = `[data-tip]:not(${IN_CONTROL}, ${IN_CONTROL} *)`;

/** How long a bubble may take to show, and to go again. */
const BUBBLE_MS = 600;
const GONE_MS = 3000;

/** The bubble's box once it shows, or null; `isGone`: once it does not. */
async function bubbleOf(el: Locator, ms: number, isGone = false) {
  const end = Date.now() + ms;
  for (;;) {
    const found = await el.evaluate((el) => window.mobileCheck.bubble(el));
    if (!found === isGone || Date.now() > end) return found;
    await sleep(30);
  }
}

/** By touch, never `click()`: the site shows a tip to a finger, not a mouse. */
async function tipRule({ tab, target, viewport: { w, h }, add }: Visit) {
  const { page } = tab;
  const tips = await page.locator(FREE_TIP).filter({ visible: true }).all();
  const failed = new Map<string, number>();
  for (const el of tips) {
    const called = await el.evaluate((el) => {
      el.scrollIntoView({ block: "center" });
      return [el.tagName.toLowerCase(), ...el.classList].join(".");
    });
    const isTapped = await el.tap({ timeout: 2000 }).then(
      () => true,
      () => false,
    );
    const at = isTapped ? await bubbleOf(el, BUBBLE_MS) : null;
    const isInside =
      at &&
      at.x >= -1 &&
      at.y >= -1 &&
      at.x + at.w <= w + 1 &&
      at.y + at.h <= h + 1;
    if (!isInside) {
      const why = !isTapped
        ? "cannot be tapped, something lies over it"
        : at
          ? `shows its bubble outside the screen, from ${px(at.x)} to ${px(at.x + at.w)}`
          : "shows no bubble on a tap";
      const key = `${called} ${why}`;
      failed.set(key, (failed.get(key) ?? 0) + 1);
    }
    if (!at) continue;
    // The second tap takes the bubble away.
    await el.tap({ timeout: 2000 }).catch(() => {});
    await bubbleOf(el, GONE_MS, true);
  }
  for (const [text, n] of failed) add("TIP", n > 1 ? `${text} (${n}x)` : text);
  // No rows in the database, for one: nothing was proved.
  if (tips.length === 0) add("TIP", "has no tip to tap", true);

  // The only button with a tip that is tapped: Escape undoes what it does. A
  // phone hides it.
  const help = page.locator(".shell__bar .shell__help");
  if (await help.isVisible()) {
    await help.tap();
    const isOpen = await page
      .waitForFunction(() => window.mobileCheck.dialog(), null, {
        timeout: 2000,
      })
      .then(
        () => true,
        () => false,
      );
    if (!isOpen) add("TIP", "button.shell__help does not act on the first tap");
    if (await bubbleOf(help, 300)) {
      add("TIP", "button.shell__help shows a bubble on a tap");
    }
    if (isOpen) await closeDialog(tab, target);
  }
  await page.evaluate(() => scrollTo(0, 0));
}

async function tapRule({ tab, viewport: { w, h }, add }: Visit) {
  const small = await tab.page.evaluate(
    ([w, h]) => window.mobileCheck.smallTargets(w, h),
    [w, h],
  );
  // The same control many times over is one row.
  for (const name of new Set(small.map((el) => el.name))) {
    const same = small.filter((el) => el.name === name);
    const sizes = [...new Set(same.map((el) => el.size))].slice(0, 4);
    const many = same.length > 1 ? ` (${same.length}x)` : "";
    add("TAP", `${name} ${sizes.join(", ")}${many} "${same[0].text}"`);
  }
}

/** Every rule on one load; first on a dialog that opened by itself. */
async function judge(visit: Visit) {
  const { tab, target, has, add } = visit;
  while (await tab.page.evaluate(() => window.mobileCheck.dialog())) {
    const over: Visit = {
      ...visit,
      add: (rule, detail) => add(rule, `(dialog) ${detail}`),
    };
    if (has("OVERFLOW")) await overflowRule(over);
    if (has("TAP")) await tapRule(over);
    await closeDialog(tab, target);
  }
  if (target.isLevel && flags.cap !== undefined) {
    await tab.page.evaluate((px) => window.mobileCheck.forceCap(px), flags.cap);
  }
  if (has("OVERFLOW")) await overflowRule(visit);
  if (has("FIT") || has("TRAP") || has("SLACK") || has("FOLLOW")) {
    await roomRules(visit);
  }
  if (has("RATIO")) await ratioRule(visit);
  if (has("CELL")) await cellRule(visit);
  if (has("DESKTOP")) await desktopRule(visit);
  if (has("TIP")) await tipRule(visit);
  if (has("TAP")) await tapRule(visit);
}

// ---- the sweep -------------------------------------------------------------

/** Pages at a time: this Mac has other work too. */
const WORKERS = 6;
/** Pages in one Chrome: its one main process handles all their requests. */
const PER_BROWSER = 2;

/** Whether a type is played in 3D: its entry has pictures, node cannot load it. */
const is3d = (type: string) =>
  /^\s*is3d: true/m.test(
    readFileSync(join(ROOT, `src/client/types/${type}/entry.ts`), "utf8"),
  );

async function findTargets(): Promise<Target[]> {
  const targets: Target[] = [];
  if (flags.parts.includes("levels")) {
    const lists = await Promise.all(
      flags.types.map(async (type) => {
        const res = await fetch(`${flags.base}/data/types/${type}.json`);
        if (!res.ok) stop(`no list of levels for ${type}: ${res.status}`);
        const list = (await res.json()) as { id: string }[];
        if (list.length === 0) console.log(`no levels: ${type}`);
        const ends = [list[0], list[list.length - 1]].filter(Boolean);
        return { type, ids: [...new Set(ends.map((level) => level.id))] };
      }),
    );
    const solid = lists.find(({ type, ids }) => ids.length > 0 && is3d(type));
    for (const { type, ids } of lists) {
      for (const id of ids) {
        targets.push({
          name: `${type}:${id}`,
          path: `/play/${id}`,
          isLevel: true,
          hasTips: id === solid?.ids[0],
        });
      }
    }
  }
  if (flags.parts.includes("pages")) {
    for (const path of PAGES) {
      const hasTips = path === "/leaderboards";
      targets.push({ name: path, path, isLevel: false, hasTips });
    }
  }
  return targets;
}

type Stop = { viewport: Viewport; locale: Locale; rules: Rule[] };
/** The loads a target needs: none that no asked rule looks at. */
function stopsOf(target: Target): Stop[] {
  const locales = flags.locale ? [flags.locale] : LOCALES;
  return locales.flatMap((locale) =>
    flags.viewports.flatMap((viewport) => {
      const rules = flags.rules.filter(
        (rule) =>
          RULES[rule](viewport, target) &&
          (locale === (flags.locale ?? LOCALES[0]) ||
            LONG_PROMPT.includes(rule)) &&
          // The baseline is in one language.
          (rule !== "DESKTOP" || locale === LOCALES[0]),
      );
      return rules.length > 0 ? [{ viewport, locale, rules }] : [];
    }),
  );
}

const rowOf = (
  { name }: Viewport,
  called: string,
  rule: Rule,
  detail: string,
  isInfo = false,
): Row => ({
  rule,
  isInfo,
  text: `${isInfo ? "info " : ""}${rule} ${name} ${called} ${detail}`,
});

async function checkTarget(browser: Browser, target: Target): Promise<Row[]> {
  const rows: Row[] = [];
  // New for each target, so that what opens on a first visit always opens at
  // its first viewport, whatever ran before it or runs beside it.
  const tabs = new Map<string, Promise<Tab>>();
  const tabFor = (isTouch: boolean, locale: Locale) => {
    const key = `${isTouch} ${locale}`;
    const tab = tabs.get(key) ?? openTab(browser, isTouch, locale);
    tabs.set(key, tab);
    return tab;
  };
  let found: Frame[] | undefined;
  const frames = async () => {
    if (found) return found;
    // A tab of its own: a dialog that opens on a first visit is still there
    // when the sweep comes to the desktop, and is judged.
    const tab = await openTab(browser, false, LOCALES[0]);
    await load(tab, target, DESKTOP);
    if (await tab.page.evaluate(() => window.mobileCheck.dialog())) {
      await closeDialog(tab, target);
    }
    if (flags.cap !== undefined) {
      await tab.page.evaluate(
        (px) => window.mobileCheck.forceCap(px),
        flags.cap,
      );
    }
    found = await tab.page.evaluate(() => window.mobileCheck.frames());
    await tab.context.close();
    return found;
  };
  for (const { viewport, locale, rules } of stopsOf(target)) {
    const tab = await tabFor(viewport !== DESKTOP, locale);
    await load(tab, target, viewport);
    const called =
      locale === LOCALES[0] ? target.name : `${target.name}@${locale}`;
    await judge({
      tab,
      target,
      viewport,
      frames,
      has: (rule) => rules.includes(rule),
      add: (...row) => rows.push(rowOf(viewport, called, ...row)),
    });
  }
  for (const tab of tabs.values()) await (await tab).context.close();
  return rows;
}

// ---- the states behind a click ---------------------------------------------

/** What a page shows only after a click, a sign-in or a solve. */
type State = {
  name: string;
  /** Where it starts from, always loaded fresh: no state needs another one. */
  path: string;
  isLevel?: true;
  /** It is the dialog that opens by itself there; else that one is closed. */
  isFirst?: true;
  /** From that page to the state. */
  reach?(tab: Tab, viewport: Viewport): Promise<void>;
  /** Shows only while the state is there: before and after it is measured. */
  proof: string;
  /** A running puzzle of the IQ test, its number. */
  puzzle?: number;
};

/** Longer than a page waits for an answer (src/client/api.ts). */
const STATE_MS = 20_000;

/** Waits until it shows and nothing moves. */
async function see(tab: Tab, selector: string) {
  await tab.page
    .waitForFunction((s) => window.mobileCheck.sees(s), selector, {
      timeout: STATE_MS,
    })
    .catch(() => {
      throw new Blocked(`${selector} does not show`);
    });
  await settle(tab);
}

async function tap({ page }: Tab, selector: string) {
  await page
    .locator(selector)
    .tap({ timeout: STATE_MS })
    .catch((e) => {
      throw new Blocked(`cannot tap ${selector}: ${firstLine(e)}`);
    });
}

/**
 * With Enter: the test's buttons take a tap that comes right after they
 * appeared for the rest of a double click (src/client/iq/buttons.tsx).
 */
async function press(tab: Tab, selector: string) {
  await see(tab, selector);
  await tab.page.locator(selector).press("Enter", { timeout: STATE_MS });
}

/** A level whose board takes a digit from its pad, and one to be solved. */
const LEVEL = "/play/s-e01";
const SOLVED = "s-m01";
/** The toolbar's buttons, and the ones that a phone moves there. */
const TOOL = {
  undo: ".shell__actions > .btn:nth-child(1)",
  reset: ".shell__actions > .btn:nth-child(2)",
  hint: ".shell__actions > .btn:nth-child(3)",
  share: ".shell__more > .btn:nth-child(2)",
  help: ".shell__more > .shell__help",
  feedback: ".shell__bar-row > .btn:last-child",
};

/** A dialog of the level that one tap opens. */
const levelDialog = (name: string, button: string, proof: string): State => ({
  name,
  path: LEVEL,
  isLevel: true,
  reach: (tab) => tap(tab, button),
  proof,
});

/** Writes the solve as a guest's game keeps it (src/client/store/guest.ts). */
async function solve(tab: Tab, viewport: Viewport) {
  const res = await fetch(`${flags.base}/data/levels/${SOLVED}.json`);
  if (!res.ok) throw new Blocked(`no level ${SOLVED}: ${res.status}`);
  const { level } = (await res.json()) as {
    level: { type: keyof typeof registry; data: unknown };
  };
  const submission = registry[level.type].solution(level.data);
  if (submission === null) throw new Blocked(`${SOLVED} has no solution`);
  const solved = { at: Date.now(), ms: 83_000, hinted: false, submission };
  await tab.page.evaluate(
    (game) => localStorage.setItem("brainful.guest.v1", game),
    JSON.stringify({ solves: { [SOLVED]: solved } }),
  );
  await load(tab, { path: `/play/${SOLVED}`, isLevel: true }, viewport);
}

const GUEST_STATES: State[] = [
  {
    name: "welcome-dialog",
    path: "/",
    isFirst: true,
    proof: ".dialog.welcome",
  },
  {
    name: "sign-in-dialog",
    path: "/",
    reach: (tab) => tap(tab, ".player__sign-in"),
    proof: '[aria-labelledby="sign-in-title"]',
  },
  levelDialog("how-to-play-dialog", TOOL.help, ".help-dialog"),
  levelDialog("hint-dialog", TOOL.hint, ".dialog.hint"),
  {
    ...levelDialog(
      "reset-dialog",
      TOOL.reset,
      '[aria-labelledby="reset-title"]',
    ),
    // It asks only when there is a move to lose.
    async reach(tab) {
      await tap(tab, ".bf-pad__key:nth-child(1)");
      await see(tab, `${TOOL.undo}:enabled`);
      await tap(tab, TOOL.reset);
    },
  },
  levelDialog(
    "feedback-dialog",
    TOOL.feedback,
    '[aria-labelledby="feedback-title"]',
  ),
  {
    ...levelDialog(
      "share-dialog",
      TOOL.share,
      '[aria-labelledby="share-title"]',
    ),
    async reach(tab) {
      // Without the system's own sheet the page shows its dialog.
      const isGone = await tab.page.evaluate(
        () =>
          Reflect.deleteProperty(Navigator.prototype, "share") &&
          navigator.share === undefined,
      );
      if (!isGone) throw new Blocked("navigator.share stays");
      await tap(tab, TOOL.share);
    },
  },
  {
    name: "/doors/1",
    path: "/doors/1",
    isLevel: true,
    proof: ".shell .shell__board > *",
  },
  {
    // The last one: from here on this guest has solved a level.
    name: "solved-level",
    path: "/about",
    reach: solve,
    proof: ".celebrate__actions",
  },
];

/** Opens the settings, then taps these one after the other. */
const settings = (name: string, taps: string[], proof: string): State => ({
  name,
  path: "/profile",
  async reach(tab) {
    await tap(tab, ".profile__head .btn");
    for (const selector of taps) {
      await see(tab, selector);
      await tap(tab, selector);
    }
  },
  proof,
});
const settingsPart = (n: number) =>
  `.settings__parts .segments__item:nth-child(${n})`;
/** The first item takes a file, the last one changes the avatar at once. */
const pickerItem = (n: number) =>
  `.picker__panel--menu .menu__item:nth-child(${n})`;

/** The least that makes a new, empty level of the type playable. */
const FIRST_EDIT: Partial<Record<string, string>> = {
  nonogram: '.bf-cell[data-x="0"][data-y="0"]',
  trail: ".trail-edit__row > .btn:nth-child(2)", // a random path
};

/** The editor of a type and its test play, each on a new draft. */
function editorStates(type: string): State[] {
  // Its entry has pictures, node cannot load it.
  const entry = readFileSync(
    join(ROOT, `src/client/types/${type}/entry.ts`),
    "utf8",
  );
  const [, en, vi] =
    entry.match(/^ {2}name: \{ en: "(.+)", vi: "(.+)" \}/m) ?? [];
  const called = flags.locale === "vi-VN" ? vi : en;
  const editor: State = {
    name: `/create:${type}`,
    path: "/create",
    async reach(tab) {
      await tap(tab, `.create__tile:has(.tcard__name:text-is("${called}"))`);
      await see(tab, ".edit .edit__play");
    },
    proof: ".edit .edit__play",
  };
  const play: State = {
    ...editor,
    name: `/create:${type}:test-play`,
    async reach(tab, viewport) {
      await editor.reach?.(tab, viewport);
      const edit = FIRST_EDIT[type];
      if (edit) await tap(tab, edit);
      await tap(tab, ".edit__play").catch(async (e: Blocked) => {
        const said = await tab.page.locator(".check").innerText();
        throw new Blocked(`${e.message}; the editor says "${said.trim()}"`);
      });
    },
    proof: ".shell .shell__board > *",
  };
  return [editor, play];
}

/** To the running puzzle `n`, from /iq: what is before it is skipped. */
async function toPuzzle(tab: Tab, n: number) {
  // Begins the week's test, or goes on with it.
  await press(tab, ".iq-page__go .btn--primary");
  for (;;) {
    await see(tab, ".iq-ready__go, .iq .shell__actions");
    if (await tab.page.locator(".iq-ready__go").isVisible()) {
      await press(tab, ".iq-ready__go .btn--primary");
      await see(tab, ".iq .shell__board > *");
    }
    const at = await tab.page
      .locator(".iq__dot")
      .evaluateAll(
        (dots) => dots.findIndex((dot) => dot.ariaCurrent === "step") + 1,
      );
    if (at === n) return;
    if (at > n || at === 0) throw new Blocked(`it is over (now ${at})`);
    // The second press counts only half a second after the first.
    await press(tab, ".iq__skip");
    await sleep(600);
    await press(tab, ".iq__skip");
    await press(tab, ".iq__go .btn--primary");
    await see(tab, ".iq-ready__go");
  }
}

const puzzleState = (n: number): State => ({
  name: `iq-test:${n}`,
  path: "/iq",
  reach: (tab) => toPuzzle(tab, n),
  // Not inert: the clock runs.
  proof: ".iq .shell__board:not([inert]) > *",
  puzzle: n,
});

const creatable = Object.entries(registry)
  .filter(([, type]) => "creatable" in type && type.creatable)
  .map(([name]) => name);

/** None of them presses what saves, deletes or signs out. */
const PLAYER_STATES: State[] = [
  { name: "/profile", path: "/profile", proof: ".profile .tiles" },
  settings("settings:profile", [settingsPart(1)], ".settings .profile__name"),
  settings("settings:security", [settingsPart(2)], ".settings .ways__danger"),
  settings("settings:preferences", [settingsPart(3)], ".settings .prefs__part"),
  settings("avatar-picker:menu", [".picker__edit"], ".picker__panel--menu"),
  settings(
    "avatar-picker:animals",
    [".picker__edit", pickerItem(2)],
    ".picker__panel--animals",
  ),
  settings(
    "avatar-picker:colors",
    [".picker__edit", pickerItem(3)],
    ".picker__panel--colors",
  ),
  { name: "/leaderboards", path: "/leaderboards", proof: ".boards__types" },
  { name: "/shop", path: "/shop", proof: ".shop__items" },
  {
    name: "/create",
    path: "/create",
    async reach({ page }) {
      const tiles = await page.locator(".create__tile").count();
      if (tiles === creatable.length) return;
      throw new Blocked(`${tiles} tiles for ${creatable.length} types`);
    },
    proof: ".create__tile",
  },
  ...creatable.flatMap(editorStates),
  ...[1, 2, 3].map(puzzleState),
];

const stateRules = ({ puzzle }: State) =>
  flags.rules.filter(
    (rule) =>
      rule === "OVERFLOW" ||
      rule === "TAP" ||
      (puzzle !== undefined && (rule === "FIT" || rule === "RATIO")),
  );

/** The puzzle that ran while it was measured, as the server has it. */
async function puzzleName({ page }: Tab, n: number): Promise<string> {
  const { test } = await page.evaluate(() =>
    fetch("/api/iq").then((res) => res.json()),
  );
  if (test?.n !== n || !test.running) {
    throw new Blocked("its time ran out while it was measured");
  }
  const has = await page.locator(".shell__board [data-fit]").count();
  return `(${test.running.type}, ${has ? "has a" : "no"} [data-fit] board)`;
}

/** Signs a new player in: one may start only one IQ test a week. */
async function signIn(tab: Tab, viewport: Viewport) {
  await load(tab, { path: "/about", isLevel: false }, viewport);
  const status = await tab.page.evaluate(
    (name) =>
      fetch("/api/auth/dev", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      }).then((res) => res.status),
    `check-${Date.now()}-${viewport.w}`,
  );
  if (status !== 200) throw new Blocked(`the dev sign-in answers ${status}`);
  await load(tab, { path: "/?signedIn=1", isLevel: false }, viewport);
  await see(tab, IS_PLAYER);
}
/** The menu of who is signed in. */
const IS_PLAYER = ".player .menu";

/** To the state from a fresh load, then every asked rule on it. */
async function measureState(tab: Tab, state: State, viewport: Viewport) {
  const { name, path, isLevel = false, isFirst, reach, proof, puzzle } = state;
  const { page } = tab;
  const target: Target = { name, path, isLevel };
  await load(tab, target, viewport);
  const isOver = () => page.evaluate(() => window.mobileCheck.dialog());
  while (!isFirst && (await isOver())) await closeDialog(tab, target);
  if (PLAYER_STATES.includes(state)) await see(tab, IS_PLAYER);
  await reach?.(tab, viewport);
  await see(tab, proof);

  const rules = stateRules(state);
  const found: Parameters<Visit["add"]>[] = [];
  const visit: Visit = {
    tab,
    target,
    viewport,
    isRandom: puzzle !== undefined,
    has: (rule) => rules.includes(rule),
    frames: async () => [],
    add: (...row) => found.push(row),
  };
  if (visit.has("OVERFLOW")) {
    await overflowRule(visit);
    const hidden = await page.evaluate(
      (h) => window.mobileCheck.unreachable(h),
      viewport.h,
    );
    if (hidden) visit.add("OVERFLOW", hidden);
  }
  if (visit.has("FIT")) await roomRules(visit);
  if (visit.has("RATIO")) await ratioRule(visit);
  if (visit.has("TAP")) await tapRule(visit);
  if (!(await page.evaluate((s) => window.mobileCheck.sees(s), proof))) {
    throw new Blocked("it closed while it was measured");
  }
  const called =
    puzzle === undefined ? name : `${name} ${await puzzleName(tab, puzzle)}`;
  return found.map((row) => rowOf(viewport, called, ...row));
}

/** The calls one state may need: with fewer left, its page may give up. */
const STATE_CALLS = 40;

/** Its rows after a line that says it was measured, or why it was not. */
async function checkState(tab: Tab, state: State, viewport: Viewport) {
  const at = `${viewport.name} ${state.name}`;
  for (let tries = 1; ; tries++) {
    while (recentCalls().length > MOST_CALLS - STATE_CALLS) await sleep(500);
    let why = "a call to the server came too late";
    try {
      const rows = await measureState(tab, state, viewport);
      if (!tab.isLate) return { line: `measured ${at}`, rows };
    } catch (e) {
      why = firstLine(e);
    }
    if (!tab.isLate || tries >= 3) {
      return { line: `NOT REACHED ${at}: ${why}`, rows: [] };
    }
  }
}

/** A guest or a player at one phone, through all these states. */
async function checkStates(
  browser: Browser,
  states: State[],
  viewport: Viewport,
) {
  const tab = await openTab(browser, true, flags.locale ?? LOCALES[0]);
  const isPlayer = PLAYER_STATES.includes(states[0]);
  const why =
    isPlayer && (await signIn(tab, viewport).then(() => "", firstLine));
  const results: Awaited<ReturnType<typeof checkState>>[] = [];
  for (const state of states) {
    const line = `NOT REACHED ${viewport.name} ${state.name}: not signed in, ${why}`;
    results.push(
      why ? { line, rows: [] } : await checkState(tab, state, viewport),
    );
  }
  await tab.context.close();
  return results;
}

/** Stops unless this is a server the check may use. */
async function checkServer() {
  await callTurn();
  const url = `${flags.base}/api/admin`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(
    () => stop(`no server answers at ${flags.base}`),
  );
  refuseLimit(url, res.status);
  const status = await res.json().catch(() => null);
  if (typeof status?.admin !== "boolean") {
    stop(`${flags.base} is not this site: ${url} answers ${res.status}`);
  }
  if (status.local === true) {
    stop(
      `the server at ${flags.base} runs in admin mode, maybe on the owner's database: start one with BRAINFUL_ADMIN=0`,
    );
  }
}

/** Whether a script can sign in: only on a local dev server. */
async function hasDevSignIn(): Promise<boolean> {
  await callTurn();
  const url = `${flags.base}/api/auth/providers`;
  const res = await fetch(url);
  refuseLimit(url, res.status);
  return (await res.json()).dev === true;
}

/** Stops unless Chrome stands in for a phone. */
async function checkTouch(browser: Browser) {
  const { page, context } = await openTab(browser, true, LOCALES[0]);
  const isTouch = await page.evaluate(
    () =>
      matchMedia("(pointer: coarse)").matches &&
      matchMedia("(hover: none)").matches,
  );
  await context.close();
  if (!isTouch) stop("this Chrome does not act as a touch screen");
}

function readBaseline(): Baseline {
  if (!existsSync(BASELINE)) {
    stop("DESKTOP has no baseline: run pnpm mobile:check --baseline first");
  }
  return JSON.parse(readFileSync(BASELINE, "utf8"));
}

async function main() {
  const from = Date.now();
  mkdirSync(OUT, { recursive: true });
  const isLoading = flags.parts.some((part) => part !== "states");
  await checkServer();
  if (!flags.baseline && isLoading && flags.rules.includes("DESKTOP")) {
    if (flags.viewports.includes(DESKTOP)) baseline = readBaseline();
  }
  const server = await startProxy();
  // Chrome leaves out this Mac's own addresses unless it is told not to.
  const launch = () =>
    chromium.launch({
      channel: "chrome",
      proxy: { server, bypass: "<-loopback>" },
    });
  const browser = await launch();
  await checkTouch(browser);

  const targets = (await findTargets()).filter(
    (target) => stopsOf(target).length > 0,
  );
  const phones = flags.viewports.filter((v) => v.phone && v.kind === "full");
  const isAsked = (state: State) =>
    flags.parts.includes("states") &&
    phones.length > 0 &&
    stateRules(state).length > 0;
  const guestStates = GUEST_STATES.filter(isAsked);
  let playerStates = PLAYER_STATES.filter(isAsked);
  // Not a pass: nothing was looked at.
  if (targets.length + guestStates.length + playerStates.length === 0) {
    stop("no rule has anything to judge there");
  }
  const browsers = [browser];
  // A guest and a player at each phone.
  const tabs = Math.max(
    Math.min(WORKERS, targets.length),
    guestStates.length + playerStates.length > 0 ? 2 * phones.length : 0,
  );
  while (browsers.length * PER_BROWSER < tabs) browsers.push(await launch());

  const rows: Row[] = [];
  const results: Row[][] = [];
  let next = 0;
  let printed = 0;
  const work = async (browser: Browser) => {
    while (next < targets.length) {
      const n = next++;
      results[n] = await checkTarget(browser, targets[n]);
      // In the targets' order, whichever page was first.
      for (; results[printed]; printed++) {
        for (const row of results[printed]) console.log(row.text);
        rows.push(...results[printed]);
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(WORKERS, targets.length) }, (_, i) =>
      work(browsers[i % browsers.length]),
    ),
  );

  if (playerStates.length > 0 && !(await hasDevSignIn())) {
    console.log("states skipped: no dev sign-in");
    playerStates = [];
  }
  const visitors = [guestStates, playerStates].filter((s) => s.length > 0);
  const found = await Promise.all(
    phones
      .flatMap((phone) => visitors.map((states) => ({ states, phone })))
      .map(({ states, phone }, i) =>
        checkStates(browsers[i % browsers.length], states, phone),
      ),
  );
  for (const state of found.flat()) {
    console.log(state.line);
    for (const row of state.rows) console.log(row.text);
    rows.push(...state.rows);
  }
  await Promise.all(browsers.map((one) => one.close()));
  const seconds = Math.round((Date.now() - from) / 1000);
  console.log(
    `${targets.length} targets, ${found.flat().length} states, ${loads} loads, ${sent} calls to the API, ${seconds} s`,
  );

  if (flags.baseline) {
    const commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: ROOT,
      encoding: "utf8",
    }).trim();
    const saved: Baseline = { commit, day: today, places: placesNow };
    writeFileSync(BASELINE, `${JSON.stringify(saved, null, 1)}\n`);
    console.log(`baseline of ${commit} (${today}): ${BASELINE}`);
    return;
  }
  const counts = flags.rules.map((rule) => {
    const own = rows.filter((row) => row.rule === rule);
    const infos = own.filter((row) => row.isInfo).length;
    return `${rule} ${own.length - infos}${infos ? ` (info ${infos})` : ""}`;
  });
  console.log(`mobile:check: ${counts.join(", ")}`);
  if (rows.some((row) => !row.isInfo)) process.exitCode = 1;
}

await main().catch((e: unknown) =>
  stop(
    e instanceof Error
      ? ((e instanceof Blocked ? undefined : e.stack) ?? e.message)
      : String(e),
  ),
);
