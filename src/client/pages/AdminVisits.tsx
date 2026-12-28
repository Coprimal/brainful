import { useEffect, useRef, useState } from "preact/hooks";
import { z } from "zod";
import { addDays, isDay } from "../../core/day.ts";
import { Difficulty } from "../../core/level.ts";
import { adminStatus } from "../admin.ts";
import { api, isStatus } from "../api.ts";
import { addMessages, type Locale, useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { clientType } from "../types/registry.ts";
import { AdminCard, AdminTabs } from "../ui/AdminCard";
import { DifficultyChip } from "../ui/Chip";
import "./admin-visits.css";

addMessages({
  en: {
    "visits.title": "Visits",
    "visits.none": "Nothing counted yet.",
    "visits.today": "Today",
    "visits.week": "Last 7 days",
    "visits.month": "Last 30 days",
    "visits.perDay": "Visits a day",
    "visits.most": "Most: {n}",
    "visits.note":
      "These are visits, not people. Days are in UTC. The lists below cover the last 30 days.",
    "visits.full":
      "The daily limit was reached, so these days are not complete: {days}.",
    "visits.from": "Source and country",
    "visits.with": "Device and sign-in",
    "visits.referrer": "Came from",
    "visits.referrer.direct": "Direct (typed address, bookmark or app)",
    "visits.browser": "Browser",
    "visits.device": "Device",
    "visits.device.phone": "Phone",
    "visits.device.tablet": "Tablet",
    "visits.device.computer": "Computer",
    "visits.country": "Country",
    "visits.player": "Guest or signed in",
    "visits.player.guest": "Guest",
    "visits.player.member": "Signed in",
    "visits.other": "Other",
    "visits.puzzles": "Puzzles",
    "visits.plays": "Plays by type",
    "visits.type": "Type",
    "visits.starts": "Started",
    "visits.solves": "Solved",
    "visits.time": "Play time",
    "visits.hours": "{h}\u00a0h {m}\u00a0min",
    "visits.minutes": "{m}\u00a0min",
    "visits.levels": "Difficulty by level",
    "visits.levels.note":
      "How hard the levels feel: all answers since the first day. Starts are plays, not people, and stop counting for a player after the first solve. After the plus: from the Feedback button.",
    "visits.level": "Level",
    "visits.too-easy": "Too easy",
    "visits.about-right": "About right",
    "visits.too-hard": "Too hard",
    "visits.easier": "Easier than its label",
    "visits.harder": "Harder than its label",
    "visits.reserve": "Reserve running low",
  },
  vi: {
    "visits.title": "Lượt truy cập",
    "visits.none": "Chưa có số liệu nào.",
    "visits.today": "Hôm nay",
    "visits.week": "7 ngày qua",
    "visits.month": "30 ngày qua",
    "visits.perDay": "Lượt truy cập mỗi ngày",
    "visits.most": "Nhiều nhất: {n}",
    "visits.note":
      "Đây là số lượt truy cập, không phải số người. Ngày tính theo giờ UTC. Các danh sách bên dưới tính trong 30 ngày qua.",
    "visits.full":
      "Đã chạm giới hạn trong ngày nên số liệu của những ngày này chưa đủ: {days}.",
    "visits.from": "Nguồn và quốc gia",
    "visits.with": "Thiết bị và đăng nhập",
    "visits.referrer": "Đến từ",
    "visits.referrer.direct": "Trực tiếp (gõ địa chỉ, dấu trang hoặc ứng dụng)",
    "visits.browser": "Trình duyệt",
    "visits.device": "Thiết bị",
    "visits.device.phone": "Điện thoại",
    "visits.device.tablet": "Máy tính bảng",
    "visits.device.computer": "Máy tính",
    "visits.country": "Quốc gia",
    "visits.player": "Khách hay đã đăng nhập",
    "visits.player.guest": "Khách",
    "visits.player.member": "Đã đăng nhập",
    "visits.other": "Khác",
    "visits.puzzles": "Câu đố",
    "visits.plays": "Lượt chơi theo loại",
    "visits.type": "Loại",
    "visits.starts": "Bắt đầu",
    "visits.solves": "Đã giải",
    "visits.time": "Thời gian chơi",
    "visits.hours": "{h}\u00a0giờ {m}\u00a0phút",
    "visits.minutes": "{m}\u00a0phút",
    "visits.levels": "Độ khó theo màn",
    "visits.levels.note":
      "Người chơi thấy các màn khó đến đâu: mọi câu trả lời từ ngày đầu tiên. Số lần bắt đầu là số lượt chơi, không phải số người, và ngừng tính với một người chơi sau khi họ giải xong lần đầu. Sau dấu cộng: từ nút Góp ý.",
    "visits.level": "Màn",
    "visits.too-easy": "Quá dễ",
    "visits.about-right": "Vừa sức",
    "visits.too-hard": "Quá khó",
    "visits.easier": "Dễ hơn mức đã ghi",
    "visits.harder": "Khó hơn mức đã ghi",
    "visits.reserve": "Kho dự trữ sắp hết",
  },
});

const Day = z.string().refine(isDay);
/** `GET /api/admin/visits`: the last 30 UTC days. */
const Visits = z.object({
  today: Day,
  days: z.array(z.object({ day: Day, n: z.number() })),
  /** Largest first. */
  counts: z.array(
    z.object({ name: z.string(), value: z.string(), n: z.number() }),
  ),
  plays: z.array(
    z.object({
      type: z.string(),
      starts: z.number(),
      solves: z.number(),
      seconds: z.number(),
    }),
  ),
  /** Days on which the server stopped counting. */
  full: z.array(Day),
  /** Official levels since the first day, the ones to look at first on top. */
  levels: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      no: z.number(),
      difficulty: Difficulty,
      starts: z.number(),
      solves: z.number(),
      tooEasy: z.number(),
      aboutRight: z.number(),
      tooHard: z.number(),
      saidEasy: z.number(),
      saidHard: z.number(),
      mismatch: z.enum(["too-easy", "too-hard"]).nullable(),
    }),
  ),
  /** Types with few levels left to release, fewest first. */
  reserve: z.array(z.object({ type: z.string(), left: z.number() })),
});
type Visits = z.infer<typeof Visits>;

/** The lists of each tab, and their values that have a word in each language. */
const TABS: [name: string, lists: [name: string, words: string[]][]][] = [
  [
    "from",
    [
      ["referrer", ["direct"]],
      ["country", []],
    ],
  ],
  [
    "with",
    [
      ["browser", []],
      ["device", ["phone", "tablet", "computer"]],
      ["player", ["guest", "member"]],
    ],
  ],
];
const BROWSERS = new Map([
  ["chrome", "Chrome"],
  ["safari", "Safari"],
  ["firefox", "Firefox"],
  ["edge", "Edge"],
  ["opera", "Opera"],
  ["samsung", "Samsung Internet"],
]);
const SHOWN = 10;

const sum = (rows: { n: number }[]) => rows.reduce((all, { n }) => all + n, 0);

function countryName(code: string, locale: Locale): string {
  try {
    const names = new Intl.DisplayNames(locale, { type: "region" });
    return names.of(code) ?? code;
  } catch {
    return code; // not written like a country code
  }
}

/** The visits and plays counted in the last 30 days, for the cards below. */
export function useVisits() {
  const [visits, setVisits] = useState<Visits>();
  const [failed, setFailed] = useState(false);
  const turn = useRef(0); // only the newest answer counts

  const load = async () => {
    const at = ++turn.current;
    setFailed(false);
    try {
      const next = Visits.parse(await api("GET", "/api/admin/visits"));
      if (at === turn.current) setVisits(next);
    } catch (e) {
      if (at !== turn.current) return;
      if (isStatus(e, 403)) {
        // The page turns to its password form; Reports, asked too, says why.
        adminStatus().catch(() => setFailed(true));
      } else setFailed(true);
    }
  };
  useEffect(() => {
    load();
    return () => {
      turn.current = Number.NaN; // equals nothing: no answer counts any more
    };
  }, []);

  return { visits: failed ? undefined : visits, failed, load };
}

/** On /admin: how many visits, and where from and with what. */
export function AdminVisits({
  visits,
  failed,
  load,
}: ReturnType<typeof useVisits>) {
  const t = useT();
  const none =
    visits &&
    visits.days.length + visits.plays.length + visits.levels.length === 0;
  return (
    <AdminCard
      icon="globe"
      tone="sky"
      title={t("visits.title")}
      note={t(none ? "visits.none" : "visits.note")}
    >
      {failed ? (
        <LoadFailed onRetry={load} />
      ) : !visits ? (
        <Waiting />
      ) : (
        !none && (
          <>
            <Totals visits={visits} />
            {visits.counts.length > 0 && (
              <AdminTabs
                group="visits"
                label={t("visits.title")}
                tabs={TABS.map(([name]) => ({ name: t(`visits.${name}`) }))}
              >
                {(i) => (
                  <div class="visits__lists">
                    {TABS[i][1].map(([name, words]) => (
                      <Counts
                        key={name}
                        name={name}
                        words={words}
                        rows={visits.counts.filter((c) => c.name === name)}
                      />
                    ))}
                  </div>
                )}
              </AdminTabs>
            )}
          </>
        )
      )}
    </AdminCard>
  );
}

/** On /admin: the types with few levels left to release. */
export function Reserve({ reserve }: Pick<Visits, "reserve">) {
  const t = useT();
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  return (
    <AdminCard icon="bag" tone="sun" title={t("visits.reserve")}>
      <ul class="visits__reserve">
        {reserve.map(({ type, left }) => (
          <li key={type}>
            <TypeName type={type} />
            <span class="visits__n">{number.format(left)}</span>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}

/** On /admin: how much the puzzles are played, and how hard they are found. */
export function Puzzles({ plays, levels }: Pick<Visits, "plays" | "levels">) {
  const t = useT();
  return (
    <AdminCard icon="play" tone="mint" title={t("visits.puzzles")}>
      <AdminTabs
        group="puzzles"
        label={t("visits.puzzles")}
        tabs={[{ name: t("visits.plays") }, { name: t("visits.levels") }]}
      >
        {(i) =>
          i === 0 ? <Plays plays={plays} /> : <Levels levels={levels} />
        }
      </AdminTabs>
    </AdminCard>
  );
}

/** A type as on Home, small: its art and its name. */
function TypeName({ type }: { type: string }) {
  const locale = useLocale();
  const known = clientType(type);
  const Art = known?.art;
  return (
    <span class="visits__type">
      {Art && <Art size={24} />}
      {known?.name[locale] ?? type}
    </span>
  );
}

function Waiting() {
  return (
    <>
      <div class="stats visits__totals" aria-busy="true">
        {[1, 2, 3].map((n) => (
          <div key={n} class="skel public__wait" />
        ))}
      </div>
      <div class="visits__lists" aria-busy="true">
        {TABS[0][1].map(([name]) => (
          <div key={name} class="skel visits__wait" />
        ))}
      </div>
    </>
  );
}

function Totals({ visits: { today, days, full } }: { visits: Visits }) {
  const t = useT();
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const since = (first: string) => sum(days.filter(({ day }) => day >= first));
  const tiles = [
    ["visits.today", since(today)],
    ["visits.week", since(addDays(today, -6))],
    ["visits.month", sum(days)],
  ] as const;
  return (
    <>
      <dl class="stats visits__totals">
        {tiles.map(([label, n]) => (
          <div key={label} class="stats__item">
            <dt>{t(label)}</dt>
            <dd>{number.format(n)}</dd>
          </div>
        ))}
      </dl>
      <Days today={today} days={days} />
      {full.length > 0 && (
        <p class="note">
          {t("visits.full", {
            days: full.map((day) => date.format(new Date(day))).join(", "),
          })}
        </p>
      )}
    </>
  );
}

/** One bar for each of the last 30 days, as high as its visits. */
function Days({ today, days }: Pick<Visits, "today" | "days">) {
  const t = useT();
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const visits = new Map(days.map(({ day, n }) => [day, n]));
  const all = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const most = Math.max(1, ...visits.values());
  return (
    <section>
      <div class="visits__over">
        <h3 class="visits__name">{t("visits.perDay")}</h3>
        <span class="note">{t("visits.most", { n: number.format(most) })}</span>
      </div>
      <ol class="visits__days">
        {all.map((day) => {
          const n = visits.get(day) ?? 0;
          const text = `${date.format(new Date(day))}: ${number.format(n)}`;
          return (
            <li key={day} data-tip={text} style={{ "--part": n / most }}>
              <span class="sr-only">{text}</span>
            </li>
          );
        })}
      </ol>
      <div class="visits__over note" aria-hidden="true">
        <span>{date.format(new Date(addDays(today, -29)))}</span>
        <span>{t("visits.today")}</span>
      </div>
    </section>
  );
}

/** The first ten, then all the others in one row. */
function Counts({
  name,
  words,
  rows,
}: {
  name: string;
  words: string[];
  rows: Visits["counts"];
}) {
  const t = useT();
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  if (rows.length === 0) return null;
  const first = rows.filter((r) => r.value !== "other").slice(0, SHOWN);
  const others = sum(rows) - sum(first);
  const most = Math.max(others, ...first.map(({ n }) => n));
  // A referrer is other people's text: never a link.
  const label = (value: string) => {
    if (name === "country") return countryName(value, locale);
    if (words.includes(value)) return t(`visits.${name}.${value}`);
    return (name === "browser" && BROWSERS.get(value)) || value;
  };
  return (
    <section>
      <h3 class="visits__name">{t(`visits.${name}`)}</h3>
      <ul class="visits__rows">
        {first.map(({ value, n }) => (
          <li key={value} style={{ "--part": n / most }}>
            <span>{label(value)}</span>
            <span class="visits__n">{number.format(n)}</span>
          </li>
        ))}
        {others > 0 && (
          <li style={{ "--part": others / most }}>
            <span>{t("visits.other")}</span>
            <span class="visits__n">{number.format(others)}</span>
          </li>
        )}
      </ul>
    </section>
  );
}

function Plays({ plays }: { plays: Visits["plays"] }) {
  const t = useT();
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const time = (seconds: number) => {
    const minutes = Math.round(seconds / 60);
    const h = Math.floor(minutes / 60);
    const m = String(minutes % 60);
    return h > 0
      ? t("visits.hours", { h: number.format(h), m })
      : t("visits.minutes", { m: minutes === 0 && seconds > 0 ? "< 1" : m });
  };
  if (plays.length === 0) return <p class="note">{t("visits.none")}</p>;
  return (
    <>
      <p class="note">{t("visits.month")}</p>
      <div class="visits__scroll">
        <table class="visits__plays" aria-label={t("visits.plays")}>
          <thead>
            <tr>
              <th scope="col">{t("visits.type")}</th>
              <th scope="col">{t("visits.starts")}</th>
              <th scope="col">{t("visits.solves")}</th>
              <th scope="col">{t("visits.time")}</th>
            </tr>
          </thead>
          <tbody>
            {plays.map(({ type, starts, solves, seconds }) => (
              <tr key={type}>
                <th scope="row">
                  <TypeName type={type} />
                </th>
                <td>{number.format(starts)}</td>
                <td>{number.format(solves)}</td>
                <td>{time(seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Levels({ levels }: { levels: Visits["levels"] }) {
  const t = useT();
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const answers = (after: number, said: number) =>
    number.format(after) + (said > 0 ? ` + ${number.format(said)}` : "");
  if (levels.length === 0) return <p class="note">{t("visits.none")}</p>;
  return (
    <>
      <p class="note">{t("visits.levels.note")}</p>
      <div class="visits__scroll">
        <table class="visits__plays" aria-label={t("visits.levels")}>
          <thead>
            <tr>
              <th scope="col">{t("visits.level")}</th>
              <th scope="col">{t("visits.starts")}</th>
              <th scope="col">{t("visits.solves")}</th>
              <th scope="col">{t("visits.too-easy")}</th>
              <th scope="col">{t("visits.about-right")}</th>
              <th scope="col">{t("visits.too-hard")}</th>
            </tr>
          </thead>
          <tbody>
            {levels.map((l) => (
              <tr key={l.id}>
                <th scope="row">
                  <span class="visits__level">
                    <a href={`/play/${l.id}`}>
                      {clientType(l.type)?.name[locale] ?? l.type} #{l.no}
                    </a>
                    <DifficultyChip difficulty={l.difficulty} />
                    {l.mismatch && (
                      <strong class="visits__unlike">
                        {t(
                          l.mismatch === "too-easy"
                            ? "visits.easier"
                            : "visits.harder",
                        )}
                      </strong>
                    )}
                  </span>
                </th>
                <td>{number.format(l.starts)}</td>
                <td>{number.format(l.solves)}</td>
                <td>{answers(l.tooEasy, l.saidEasy)}</td>
                <td>{number.format(l.aboutRight)}</td>
                <td>{answers(l.tooHard, l.saidHard)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
