/// <reference lib="dom" />
// `pnpm scale:browser [--guest-only] [--base http://localhost:5179]
// [--out <file>]`: what the site's pages cost in the Chrome of this Mac, its
// CPU slowed down 4 times, on a database of fill.ts, as a markdown table.
// `--guest-only`: for a built site, which has no dev sign-in. Needs a server
// without admin mode (BRAINFUL_ADMIN=0).
//
// Like http.ts it never writes into another database; what it spends there is
// one solve of the clone that only it plays as.
// Exit 1: a page failed. Exit 2: nothing can be measured.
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
import {
  ask,
  BASE,
  BROWSER_CLONE,
  checkDatabase,
  countCall,
  type List,
  machine,
  madeLevels,
  options,
  type Progress,
  printer,
  room,
  signIn,
  stop,
  TYPES,
} from "./http.ts";

const SCRIPT = "scale:browser";
const SLOWDOWN = 4;
/** The most calls that one row may send: they must fit the server's limit. */
const ROW_CALLS = 40;
/** The Badges dialog alone can take minutes. */
const LONGEST_MS = 900_000;
/**
 * Nothing happens for so long once a page is done. Longer than the watcher of
 * the badges waits after a change (DELAY_MS of src/client/badges/unlock.ts).
 */
const QUIET_MS = 2000;
/** The site's copy of the list of levels, in localStorage. */
const COPY = "brainful.levels";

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
      return {
        placeholderAt,
        contentAt,
        tasks: lengths.length,
        longest: Math.max(0, ...lengths),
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
} & Omit<Asked, "isClick">;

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
  context.on("request", (req) => {
    if (!isApi(req.url())) return;
    countCall();
    api.push(new URL(req.url()).pathname);
    pending.add(req);
  });
  context.on("requestfinished", (req) => pending.delete(req));
  context.on("requestfailed", (req) => {
    if (pending.delete(req)) problems.push(`no answer to ${req.url()}`);
  });
  context.on("response", (res) => {
    if (isApi(res.url()) && res.status() >= 400) {
      problems.push(`${res.url()} answers ${res.status()}`);
    }
  });
  /** Until every call is answered and the page has nothing more to do. */
  const settle = async () => {
    for (let seen = -1; seen !== api.length || pending.size > 0; ) {
      seen = api.length;
      await page.evaluate((ms) => window.scaleCheck.quiet(ms), QUIET_MS);
    }
  };
  return { context, page, api, problems, settle };
}

/** The cells of a visit's row. */
async function measure(browser: Browser, visitor: Visitor, visit: Visit) {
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
      await page.evaluate((key) => {
        localStorage.removeItem(key); // whether the click writes it again
        window.scaleCheck.arm();
      }, COPY);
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
      (key) => localStorage.getItem(key)?.length,
      COPY,
    );
    const { placeholderAt, contentAt, tasks, longest, sum } =
      await page.evaluate(() => window.scaleCheck.result());
    const ms = (at: number | undefined) => at?.toFixed(0) ?? "none";
    const called = [...new Set(api)].map((p) =>
      p.replace("/api/", "").replace(/^(attempts)\/[^/]+/, "$1/<id>"),
    );
    return [
      ms(longest),
      `${ms(sum)} (${tasks})`,
      ms(placeholderAt),
      ms(contentAt),
      api.length,
      copy === undefined ? "no" : `${Math.round(copy / 1000)} kB`,
      [visit.note, called.join(", ")].filter(Boolean).join("; "),
    ];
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

/** The clone as a visitor who comes back: signed in, with the game's copy. */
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
    origin.localStorage = origin.localStorage.filter((e) => e.name !== COPY);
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

async function main() {
  const { isOn: isGuestOnly, out } = options(SCRIPT, "guest-only");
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
    await table(browser, isGuestOnly, out);
  } finally {
    await browser.close();
  }
}

async function table(browser: Browser, isGuestOnly: boolean, out: string) {
  const say = printer(out);
  const { levels } = (await ask<List>("/api/levels")).body;
  say(`# ${SCRIPT}${isGuestOnly ? " --guest-only" : ""}

${machine()}; Chrome ${browser.version()}, CPU slowed down ${SLOWDOWN} times; ${BASE}, ${levels.length} generated levels. Each row is one sample, in a browser with an empty cache; its long tasks (over 50 ms) are wall ms of the slowed main thread, with their number. The times to the placeholder and to the content are wall ms from the click, or from the start of a load, to the first frame that shows it; "none": no frame showed a placeholder. The copy is \`${COPY}\`: its size when this load or click wrote it.

| page | visitor | longest task ms | long tasks ms | placeholder ms | content ms | /api/* requests | localStorage copy | note |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |`);
  const row = async (
    visitor: Visitor,
    name: string,
    visit: () => Visit | Promise<Visit>,
  ) => {
    let cells: (string | number)[];
    try {
      cells = await measure(browser, visitor, await visit());
    } catch (e) {
      const isRefill = e instanceof Refill;
      const [why] = (e as Error).message.split("\n");
      if (!isRefill) {
        console.error(`${SCRIPT}: ${name}: ${why}`);
        process.exitCode = 1;
      }
      const word = isRefill ? "refill" : "FAILED";
      cells = [word, "-", "-", "-", "-", "-", why];
    }
    say(`| ${name} | ${visitor.who} | ${cells.join(" | ")} |`);
  };

  const guestVisits = [HOME, DAILY, MONTH_BY_ADDRESS, TYPE_PAGE];
  const playerVisits = [
    HOME,
    DAILY,
    MONTH_BY_CLICK,
    TYPE_PAGE,
    PROFILE,
    BADGES,
  ];
  await warmUp(browser, [
    "/",
    "/daily",
    "/archive",
    `/type/${TYPE}`,
    ...(isGuestOnly ? [] : ["/profile"]),
  ]);
  for (const visit of guestVisits) await row(GUEST, visit.name, () => visit);
  if (isGuestOnly) return;

  const clone = await signIn(BROWSER_CLONE);
  const player = await playerVisitor(browser, clone.cookie);
  for (const visit of playerVisits) await row(player, visit.name, () => visit);
  await row(player, SOLVE, () => solveVisit(clone.progress));
}

await main().catch((e: unknown) =>
  stop(SCRIPT, e instanceof Error ? (e.stack ?? e.message) : String(e)),
);
