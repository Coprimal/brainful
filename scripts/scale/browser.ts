/// <reference lib="dom" />
// `pnpm scale:browser [--guest-only] [--must <text>]...
// [--requests guest=<n>,player=<n>] [--base http://localhost:5179]
// [--out <file>]`: what the site's pages cost in the Chrome of this Mac, its
// CPU slowed down 4 times, on a database of fill.ts, as a markdown table.
// `--guest-only`: for a built site, which has no dev sign-in. Needs a server
// without admin mode (BRAINFUL_ADMIN=0). `--must`: each row with that text in
// its name must keep to the budgets below; `all`: every row. `--requests`: the
// most calls to the API that a visitor's load of Home may send.
//
// Like http.ts it never writes into another database; what it spends there is
// one solve of the clone that only it plays as, and a level that the clone and a
// guest each open.
// Exit 1: a page failed, or is over its budget. Exit 2: nothing can be measured.
import { existsSync, realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  type Page,
  type Request,
} from "playwright-core";
import { z } from "zod";
import { addDays, monthStart, utcDay } from "../../src/core/day.ts";
import type { LevelEntry, LevelFile } from "../../src/core/level.ts";
import { levelType } from "../../src/core/registry.ts";
import type { Site } from "../../src/core/site.ts";
import {
  ask,
  BASE,
  BROWSER_CLONE,
  checkDatabase,
  countCall,
  type List,
  machine,
  madeLevels,
  type Progress,
  printer,
  room,
  signIn,
  stop,
  TYPES,
} from "./http.ts";

const SCRIPT = "scale:browser";
const SLOWDOWN = 4;
/** The budgets: the most ms of a task after the first paint, or after a click, */
const MOST_TASK_MS = 250;
/** from a click to its placeholder, or to the content if there was none, */
const MOST_REACTION_MS = 100;
/** and from a click to its content. */
const MOST_CONTENT_MS = 1000;
/** The most calls that one row may send: they must fit the server's limit. */
const ROW_CALLS = 40;
/** The Badges dialog alone can take minutes. */
const LONGEST_MS = 900_000;
/**
 * Nothing happens for so long once a page is done. Longer than the watcher of
 * the badges waits after a change (DELAY_MS of src/client/badges/unlock.ts).
 */
const QUIET_MS = 2000;
/** The longest wait for that: a page that is never done fails. */
const MOST_SETTLE_MS = 120_000;
/** What the site keeps of levels in localStorage: with it a load asks for less. */
const COPIES = ["brainful.site", "brainful.own"];

// ---- in the page -------------------------------------------------------------

type Asked = {
  /** What stands in for the content, and the content: CSS selectors. */
  placeholder: string;
  content: string;
  /** Timed from a click, not from the start of the load. */
  isClick: boolean;
};

declare global {
  interface Window {
    scaleCheck: ReturnType<typeof pageTools>;
  }
}

/**
 * Runs in every page before its own scripts. Sent as text, so it uses nothing
 * from outside itself.
 */
function pageTools({ placeholder, content, isClick }: Asked) {
  const tasks: { start: number; end: number }[] = [];
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) {
      tasks.push({ start: startTime, end: startTime + duration });
    }
  }).observe({ type: "longtask", buffered: true });

  let from = 0;
  let placeholderAt: number | undefined;
  let contentAt: number | undefined;
  const isSeen = (selector: string) =>
    [...document.querySelectorAll(selector)].some(
      (el) => el.getClientRects().length > 0,
    );
  /** At the start of each frame: what it is about to show. */
  const look = () => {
    const now = performance.now() - from;
    if (isSeen(content)) {
      contentAt = now;
      return;
    }
    if (isSeen(placeholder)) placeholderAt ??= now;
    requestAnimationFrame(look);
  };
  if (!isClick) requestAnimationFrame(look);

  return {
    /** The next click is the one to time. */
    arm: () =>
      addEventListener(
        "pointerup",
        (e) => {
          from = e.timeStamp;
          requestAnimationFrame(look);
        },
        { capture: true, once: true },
      ),
    isDone: () => contentAt !== undefined,
    /** Until the main thread has been free for `ms`. */
    quiet: async (ms: number) => {
      let last = performance.now();
      let since = last;
      while (last - since < ms) {
        await new Promise((done) => setTimeout(done, 50));
        const now = performance.now();
        // The timer came late: something ran, maybe not in `tasks` yet.
        if (now - last > 100) since = now;
        last = now;
      }
    },
    result: () => {
      const own = tasks.filter((t) => t.end > from);
      const lengths = own.map((t) => t.end - t.start);
      const paint = performance.getEntriesByName("first-paint")[0];
      const since = isClick ? from : (paint?.startTime ?? 0);
      const later = tasks.filter((t) => t.start >= since);
      return {
        placeholderAt,
        contentAt,
        tasks: lengths.length,
        longest: Math.max(0, ...lengths),
        /** Of those that began after the first paint, or after the click. */
        longestAfter: Math.max(0, ...later.map((t) => t.end - t.start)),
        sum: lengths.reduce((sum, ms) => sum + ms, 0),
      };
    },
  };
}

// ---- one page ----------------------------------------------------------------

type Visit = {
  name: string;
  /** Where it begins. Without a `click` the load of this page is timed. */
  path: string;
  /** What the timed click is on; `start` shows once `path` is ready for it. */
  click?: string;
  start?: string;
  /** What comes before the timed click. */
  prepare?(page: Page): Promise<void>;
  note?: string;
  /** Of the budgets, only the one for the time to its reaction is for it. */
  isReactionOnly?: boolean;
} & Omit<Asked, "isClick">;

/** What a row is judged by. */
type Measured = {
  isClick: boolean;
  isReactionOnly?: boolean;
  longestAfter: number;
  placeholderAt?: number;
  contentAt?: number;
  requests: number;
};

type Visitor = { who: string; state: BrowserContextOptions["storageState"] };

/** The menu of who is signed in. */
const IS_PLAYER = ".player .menu";

const isApi = (url: string) => new URL(url).pathname.startsWith("/api/");

/** A page of a visitor's own, and its calls to the API. */
async function open(browser: Browser, { state }: Visitor, asked?: Asked) {
  const context = await browser.newContext({
    locale: "en-US",
    storageState: state,
  });
  // An edit of the sources must not reload a page while it is measured.
  await context.routeWebSocket(/./, () => {});
  // The resolver's rules go by the host alone: another port is another server.
  await context.route(/./, (route) => {
    const url = route.request().url();
    const { origin, protocol } = new URL(url);
    if (origin === BASE || protocol === "data:" || protocol === "blob:") {
      return route.continue();
    }
    console.error(`${SCRIPT}: aborted ${url}`);
    return route.abort();
  });
  if (asked) {
    await context.addInitScript(
      `window.scaleCheck = (${pageTools})(${JSON.stringify(asked)})`,
    );
  }
  const page = await context.newPage();
  page.setDefaultTimeout(120_000);
  const pending = new Set<Request>();
  const api: string[] = [];
  const problems: string[] = [];
  /** How often a call was sent, answered or failed. */
  let news = 0;
  context.on("request", (req) => {
    if (!isApi(req.url())) return;
    countCall();
    api.push(new URL(req.url()).pathname);
    pending.add(req);
    news++;
  });
  context.on("requestfinished", (req) => {
    if (pending.delete(req)) news++;
  });
  context.on("requestfailed", (req) => {
    if (!pending.delete(req)) return;
    news++;
    problems.push(`no answer to ${req.url()}`);
  });
  context.on("response", (res) => {
    if (isApi(res.url()) && res.status() >= 400) {
      problems.push(`${res.url()} answers ${res.status()}`);
    }
  });
  /**
   * Until every call is answered and the page has nothing more to do: the whole
   * wait again after each answer, for what comes of it may begin a while later.
   */
  const settle = async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, fail) => {
      timer = setTimeout(
        () => fail(new Error(`never quiet in ${MOST_SETTLE_MS} ms`)),
        MOST_SETTLE_MS,
      );
    });
    try {
      for (let seen = -1; seen !== news || pending.size > 0; ) {
        seen = news;
        const quiet = page.evaluate(
          (ms) => window.scaleCheck.quiet(ms),
          QUIET_MS,
        );
        await Promise.race([quiet, limit]);
      }
    } finally {
      clearTimeout(timer);
    }
  };
  return { context, page, api, problems, settle };
}

/** The cells of a visit's row, and what it is judged by. */
async function measure(
  browser: Browser,
  visitor: Visitor,
  visit: Visit,
): Promise<{ cells: (string | number)[]; measured: Measured }> {
  await room(ROW_CALLS);
  const { path, start, prepare, click } = visit;
  const { placeholder, content } = visit;
  const isClick = click !== undefined;
  const tab = await open(browser, visitor, { placeholder, content, isClick });
  const { context, page, api, problems, settle } = tab;
  try {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
    await page.goto(BASE + path, { waitUntil: "commit" });
    if (isClick) {
      if (start) await page.waitForSelector(start);
      await settle();
      await prepare?.(page);
      await page.evaluate((keys) => {
        // Whether the click writes them again.
        for (const key of keys) localStorage.removeItem(key);
        window.scaleCheck.arm();
      }, COPIES);
      api.length = 0;
      // By its place alone: a board draws over its own cells.
      await page.locator(click).first().click({ force: true });
    }
    await page.waitForFunction(() => window.scaleCheck.isDone(), null, {
      timeout: LONGEST_MS,
    });
    await settle();
    const isPlayer = (await page.locator(IS_PLAYER).count()) > 0;
    if (isPlayer !== (visitor.who === BROWSER_CLONE)) {
      problems.push(isPlayer ? "a player is signed in" : "nobody is signed in");
    }
    if (problems.length > 0) throw new Error(problems.join("; "));
    const copy = await page.evaluate(
      (keys) =>
        keys.reduce(
          (sum, key) => sum + (localStorage.getItem(key)?.length ?? 0),
          0,
        ),
      COPIES,
    );
    const result = await page.evaluate(() => window.scaleCheck.result());
    const { placeholderAt, contentAt, tasks, longest, sum } = result;
    const { longestAfter } = result;
    const ms = (at: number | undefined) => at?.toFixed(0) ?? "none";
    const called = [...new Set(api)].map((p) =>
      p.replace("/api/", "").replace(/^(attempts)\/[^/]+/, "$1/<id>"),
    );
    const after = isClick ? "" : `after the first paint: ${ms(longestAfter)}`;
    const cells = [
      ms(longest),
      `${ms(sum)} (${tasks})`,
      ms(placeholderAt),
      ms(contentAt),
      api.length,
      copy === 0 ? "no" : `${Math.round(copy / 1000)} kB`,
      [visit.note, after, called.join(", ")].filter(Boolean).join("; "),
    ];
    const { isReactionOnly } = visit;
    const requests = api.length;
    return {
      cells,
      measured: { ...result, isClick, isReactionOnly, requests },
    };
  } finally {
    await context.close();
  }
}

// ---- the pages ---------------------------------------------------------------

const [TYPE] = TYPES;
const lastMonth = monthStart(addDays(monthStart(utcDay(Date.now())), -1)).slice(
  0,
  7,
);

const HOME: Visit = {
  name: "Home, load",
  path: "/",
  placeholder: ".home .skel",
  content: ".home a.day",
};
const fromHome = { path: "/", start: HOME.content };
const DAILY: Visit = {
  name: "Daily, click on Home",
  ...fromHome,
  click: '.nav a[href="/daily"]',
  placeholder: ".page-wait, .daily .skel",
  content: ".daily a.day",
};
/** It opens a level of any type, whose own cost is not this row's to judge. */
const RANDOM: Visit = {
  name: "Random level, click on Daily",
  path: "/daily",
  start: ".daily .levels__tools .btn:not([disabled])",
  click: ".daily .levels__tools .btn:not([disabled])",
  placeholder:
    '.daily .levels__tools .btn[aria-busy="true"], .page-wait, .skel-level',
  content: ".shell__board",
  isReactionOnly: true,
};
const TYPE_PAGE: Visit = {
  name: "A type's page, click on Home",
  ...fromHome,
  click: `a.tcard[href="/type/${TYPE}"]`,
  placeholder: ".page-wait, .lcards[aria-busy]",
  content: ".lcards:not([aria-busy]) .lcard__card",
};
const MONTH = {
  path: `/archive?month=${lastMonth}`,
  placeholder: ".page-wait, .calendar--wait",
  content: `.calendar a.is-past[href*="day=${lastMonth}-"]`,
};
/** A guest's months take no click: the Archive is not theirs yet. */
const MONTH_BY_ADDRESS: Visit = {
  name: "Archive, a month's address",
  ...MONTH,
};
const MONTH_BY_CLICK: Visit = {
  ...MONTH,
  name: "Archive, click on the month before",
  path: "/archive",
  start: ".calendar",
  click: `.calendar__head a[href$="month=${lastMonth}"]`,
};
/** Its button for all badges is there once they are worked out. */
const PROFILE: Visit = {
  name: "Profile, load",
  path: "/profile",
  placeholder: ".badges[data-loading], .page-wait",
  content: ".profile__all",
};
const BADGES: Visit = {
  name: "Badges dialog, click on the profile",
  path: "/profile",
  start: ".profile__all",
  click: ".profile__all",
  placeholder: ".badges-dialog .wait",
  content: ".badges-dialog .badges__item",
};

const Taps = z.strictObject({
  taps: z.array(z.tuple([z.int(), z.int()])).min(1),
});
/** The cells to click, [x, y], when a level's solution is nothing else. */
const tapsOf = ({ type, data }: Pick<LevelFile, "type" | "data">) =>
  Taps.safeParse(levelType(type)?.solution(data)).data?.taps;

/** Unsolved levels that must be left in a band, or a solve opens the reserve. */
const SPARE = 7;

const SOLVE = "A solve, its last click on the board";
/** A level of the clone's to solve by clicks, the last of them timed. */
async function solveVisit({ solves }: Progress): Promise<Visit> {
  const type = madeLevels().find((l) => tapsOf(l))?.type;
  if (!type) throw new Error("no type is solved by taps on cells alone");
  const { levels } = (await ask<List>(`/api/levels?type=${type}`)).body;
  const left = new Map<string, LevelEntry[]>();
  for (const level of levels) {
    if (Object.hasOwn(solves, level.id) || level.timeLimit) continue;
    if (level.difficulty === "superhard") continue;
    const band = left.get(level.difficulty) ?? [];
    left.set(level.difficulty, [...band, level]);
  }
  const [most = []] = [...left.values()].sort((a, b) => b.length - a.length);
  if (most.length < SPARE) throw new Refill();
  const { id } = most[0];
  const { level } = (await ask<{ level: LevelFile }>(`/api/levels/${id}`)).body;
  const taps = tapsOf(level);
  if (!taps) throw new Error(`${id} has no solution by taps`);
  const cells = taps.map(
    ([x, y]) => `.shell__board [data-x="${x}"][data-y="${y}"]`,
  );
  return {
    name: SOLVE,
    path: `/play/${id}`,
    start: ".shell__board [data-x]",
    async prepare(page) {
      if ((await page.locator('[aria-modal="true"]').count()) > 0) {
        await page.keyboard.press("Escape"); // the guide
      }
      for (const cell of cells.slice(0, -1)) {
        await page.locator(cell).click({ force: true });
      }
    },
    click: cells[cells.length - 1],
    // The card is there at once, its stars once the server has the solve.
    placeholder: ".celebrate",
    content: ".celebrate__total",
    note: `${id}, ${taps.length} clicks`,
  };
}
/** The clone has solved too much: the database must be filled again. */
class Refill extends Error {}

const GUEST_VISITS = [HOME, DAILY, RANDOM, MONTH_BY_ADDRESS, TYPE_PAGE];
/** The solve comes after them. */
const PLAYER_VISITS = [
  HOME,
  DAILY,
  RANDOM,
  MONTH_BY_CLICK,
  TYPE_PAGE,
  PROFILE,
  BADGES,
];

// ---- the budgets -------------------------------------------------------------

type Limits = {
  /** Texts in the names of the rows to judge, or "all". */
  must: readonly string[];
  /** The most requests of a load of Home. */
  requests: readonly { isGuest: boolean; most: number }[];
};

/** What the script was asked; throws if it cannot be done. */
export function readFlags(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      "guest-only": { type: "boolean", default: false },
      must: { type: "string", multiple: true, default: [] },
      requests: { type: "string", multiple: true, default: [] },
      base: { type: "string", default: BASE },
      out: { type: "string" },
    },
  });
  const { must, base, "guest-only": isGuestOnly } = values;
  const visits = isGuestOnly
    ? GUEST_VISITS
    : [...GUEST_VISITS, ...PLAYER_VISITS];
  const names = new Set(visits.map((v) => v.name));
  if (!isGuestOnly) names.add(SOLVE);
  for (const text of must) {
    if (text !== "all" && ![...names].some((name) => name.includes(text))) {
      throw new Error(
        `no row holds "${text}"; there are ${[...names].join("; ")}`,
      );
    }
  }
  const requests = values.requests
    .flatMap((text) => text.split(","))
    .map((text) => {
      const [, who, most] = text.match(/^(guest|player)=(\d+)$/) ?? [];
      if (!who) {
        throw new Error(`--requests takes guest=<n>,player=<n>, not "${text}"`);
      }
      if (who === "player" && isGuestOnly) {
        throw new Error("--requests names the player, who is not measured");
      }
      return { isGuest: who === "guest", most: Number(most) };
    });
  if (base !== BASE) throw new Error(`--base takes only ${BASE}, not ${base}`);
  // Now, not after minutes of measuring.
  const out = values.out ? resolve(values.out) : "";
  if (out && !existsSync(dirname(out))) {
    throw new Error(`no folder ${dirname(out)}`);
  }
  return { isGuestOnly, out, limits: { must, requests } };
}

/** What is wrong with a row, or with the word that it has for its numbers. */
export function judge(
  name: string,
  who: string,
  row: Measured | "FAILED" | "refill",
  { must, requests }: Limits,
): string[] {
  const isNamed = must.some((text) => text === "all" || name.includes(text));
  if (typeof row === "string") {
    return isNamed ? [`no time: ${name}, ${who}: ${row}`] : [];
  }
  const over = (what: string, value: number, most: number) =>
    value > most
      ? [`over budget: ${name}, ${who}: ${what} ${value} > ${most}`]
      : [];
  const overMs = (what: string, ms: number, most: number) =>
    over(what, Number(ms.toFixed(1)), most);

  const { isClick, isReactionOnly, longestAfter } = row;
  const { placeholderAt, contentAt = Number.POSITIVE_INFINITY } = row;
  const found: string[] = [];
  if (isNamed && !isReactionOnly) {
    const what = `longest task after the ${isClick ? "click" : "first paint"}`;
    found.push(...overMs(what, longestAfter, MOST_TASK_MS));
  }
  if (isNamed && isClick) {
    const what = placeholderAt === undefined ? "first content" : "placeholder";
    found.push(...overMs(what, placeholderAt ?? contentAt, MOST_REACTION_MS));
  }
  if (isNamed && isClick && !isReactionOnly) {
    found.push(...overMs("content", contentAt, MOST_CONTENT_MS));
  }
  if (name === HOME.name) {
    for (const { isGuest, most } of requests) {
      if (isGuest !== (who === GUEST.who)) continue;
      found.push(...over("/api/* requests", row.requests, most));
    }
  }
  return found;
}

// ---- the table ---------------------------------------------------------------

const GUEST: Visitor = {
  who: "guest",
  // One who was here before: the welcome is closed.
  state: {
    cookies: [],
    origins: [
      {
        origin: BASE,
        localStorage: [{ name: "brainful.welcome.v1", value: "guest" }],
      },
    ],
  },
};

/**
 * The clone as a visitor who comes back: signed in, with the game's copy but
 * none of its levels.
 */
async function playerVisitor(browser: Browser, cookie: string) {
  const [name, value] = cookie.split("=");
  const signedIn: Visitor = {
    who: BROWSER_CLONE,
    state: {
      cookies: [
        {
          name,
          value,
          domain: "localhost",
          path: "/",
          expires: -1,
          httpOnly: true,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  };
  const { context, page } = await open(browser, signedIn);
  await page.goto(`${BASE}/?signedIn=1`);
  await page.waitForSelector(IS_PLAYER);
  const state = await context.storageState();
  await context.close();
  for (const origin of state.origins) {
    origin.localStorage = origin.localStorage.filter(
      (e) => !COPIES.includes(e.name),
    );
  }
  return { ...signedIn, state };
}

/** Once each: a dev server compiles what a page needs as it is asked for it. */
async function warmUp(browser: Browser, paths: readonly string[]) {
  for (const path of paths) {
    await room(ROW_CALLS);
    const { context, page } = await open(browser, GUEST);
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    await context.close();
  }
}

function flags() {
  try {
    return readFlags(process.argv.slice(2));
  } catch (e) {
    return stop(
      SCRIPT,
      `${(e as Error).message}\n\nUsage: pnpm ${SCRIPT} [--guest-only] [--must <text>]... [--requests guest=<n>,player=<n>] [--base ${BASE}] [--out <file>]`,
    );
  }
}

async function main() {
  const { isGuestOnly, out, limits } = flags();
  await checkDatabase(SCRIPT);
  const { body: admin } = await ask<{ admin: boolean }>("/api/admin");
  if (admin.admin) {
    stop(SCRIPT, "the server is in admin mode: start it with BRAINFUL_ADMIN=0");
  }
  const { body: ways } = await ask<{ dev: boolean }>("/api/auth/providers");
  if (!isGuestOnly && !ways.dev) {
    stop(SCRIPT, "this site has no dev sign-in: use --guest-only");
  }
  const browser = await chromium.launch({
    channel: "chrome",
    // Chrome's own errands go nowhere.
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"],
  });
  try {
    await table(browser, isGuestOnly, out, limits);
  } finally {
    await browser.close();
  }
}

async function table(
  browser: Browser,
  isGuestOnly: boolean,
  out: string,
  limits: Limits,
) {
  const say = printer(out);
  const today = utcDay(Date.now());
  const { counts } = (await ask<Site>(`/api/site?day=${today}`)).body;
  const levels = Object.values(counts)
    .flatMap((ofType) => Object.values(ofType))
    .reduce((sum, n) => sum + n, 0);
  say(`# ${SCRIPT}${isGuestOnly ? " --guest-only" : ""}

${machine()}; Chrome ${browser.version()}, CPU slowed down ${SLOWDOWN} times; ${BASE}, ${levels} published levels. Each row is one sample, in a browser with an empty cache; its long tasks (over 50 ms) are wall ms of the slowed main thread, with their number. The times to the placeholder and to the content are wall ms from the click, or from the start of a load, to the first frame that shows it; "none": no frame showed a placeholder. The copy is \`${COPIES.join("` and `")}\` together: their size when this load or click wrote them.

| page | visitor | longest task ms | long tasks ms | placeholder ms | content ms | /api/* requests | localStorage copy | note |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |`);
  const problems: string[] = [];
  const row = async (
    visitor: Visitor,
    name: string,
    visit: () => Visit | Promise<Visit>,
  ) => {
    let cells: (string | number)[];
    let outcome: Parameters<typeof judge>[2];
    try {
      const taken = await measure(browser, visitor, await visit());
      cells = taken.cells;
      outcome = taken.measured;
    } catch (e) {
      const isRefill = e instanceof Refill;
      const [why] = (e as Error).message.split("\n");
      if (!isRefill) {
        console.error(`${SCRIPT}: ${name}: ${why}`);
        process.exitCode = 1;
      }
      outcome = isRefill ? "refill" : "FAILED";
      cells = [outcome, "-", "-", "-", "-", "-", why];
    }
    say(`| ${name} | ${visitor.who} | ${cells.join(" | ")} |`);
    problems.push(...judge(name, visitor.who, outcome, limits));
  };

  try {
    await warmUp(browser, [
      "/",
      "/daily",
      "/archive",
      `/type/${TYPE}`,
      ...(isGuestOnly ? [] : ["/profile"]),
    ]);
    for (const visit of GUEST_VISITS) await row(GUEST, visit.name, () => visit);
    if (!isGuestOnly) {
      const clone = await signIn(BROWSER_CLONE);
      const player = await playerVisitor(browser, clone.cookie);
      for (const visit of PLAYER_VISITS) {
        await row(player, visit.name, () => visit);
      }
      await row(player, SOLVE, () => solveVisit(clone.progress));
    }
  } finally {
    // Also what was found before a step that stops the script.
    for (const problem of problems) console.error(`${SCRIPT}: ${problem}`);
    if (problems.length > 0) process.exitCode = 1;
  }
}

// Only as a script, by any path: its rules can be tried without a page.
const [, script] = process.argv;
if (script && realpathSync(script) === fileURLToPath(import.meta.url)) {
  await main().catch((e: unknown) =>
    stop(SCRIPT, e instanceof Error ? (e.stack ?? e.message) : String(e)),
  );
}
