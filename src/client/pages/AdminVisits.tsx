import { useEffect, useRef, useState } from "preact/hooks";
import { z } from "zod";
import { addDays, isDay } from "../../core/day.ts";
import { adminStatus } from "../admin.ts";
import { api, isStatus } from "../api.ts";
import { addMessages, type Locale, useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { clientType } from "../types/registry.ts";
import "./admin-visits.css";

addMessages({
  en: {
    "visits.title": "Visits",
    "visits.none": "Nothing counted yet.",
    "visits.today": "Today",
    "visits.week": "Last 7 days",
    "visits.month": "Last 30 days",
    "visits.note":
      "These are visits, not people. Days are in UTC. The lists below cover the last 30 days.",
    "visits.full":
      "The daily limit was reached, so these days are not complete: {days}.",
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
    "visits.plays": "By puzzle type",
    "visits.type": "Type",
    "visits.starts": "Started",
    "visits.solves": "Solved",
    "visits.time": "Play time",
    "visits.hours": "{h}\u00a0h {m}\u00a0min",
    "visits.minutes": "{m}\u00a0min",
  },
  vi: {
    "visits.title": "Lượt truy cập",
    "visits.none": "Chưa có số liệu nào.",
    "visits.today": "Hôm nay",
    "visits.week": "7 ngày qua",
    "visits.month": "30 ngày qua",
    "visits.note":
      "Đây là số lượt truy cập, không phải số người. Ngày tính theo giờ UTC. Các danh sách bên dưới tính trong 30 ngày qua.",
    "visits.full":
      "Đã chạm giới hạn trong ngày nên số liệu của những ngày này chưa đủ: {days}.",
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
    "visits.plays": "Theo loại câu đố",
    "visits.type": "Loại",
    "visits.starts": "Bắt đầu",
    "visits.solves": "Đã giải",
    "visits.time": "Thời gian chơi",
    "visits.hours": "{h}\u00a0giờ {m}\u00a0phút",
    "visits.minutes": "{m}\u00a0phút",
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
});
type Visits = z.infer<typeof Visits>;

/** The lists, and their values that have a word in each language. */
const LISTS: [name: string, words: string[]][] = [
  ["referrer", ["direct"]],
  ["country", []],
  ["browser", []],
  ["device", ["phone", "tablet", "computer"]],
  ["player", ["guest", "member"]],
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

/** On /admin: the visits and plays counted in the last 30 days. */
export function AdminVisits() {
  const t = useT();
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

  return (
    <section class="visits">
      <h2 class="section-title">{t("visits.title")}</h2>
      {failed ? (
        <LoadFailed onRetry={load} />
      ) : !visits ? (
        <Waiting />
      ) : visits.days.length + visits.plays.length === 0 ? (
        <p class="note">{t("visits.none")}</p>
      ) : (
        <>
          <Totals visits={visits} />
          <div class="visits__lists">
            {LISTS.map(([name, words]) => (
              <Counts
                key={name}
                name={name}
                words={words}
                rows={visits.counts.filter((c) => c.name === name)}
              />
            ))}
          </div>
          {visits.plays.length > 0 && <Plays plays={visits.plays} />}
        </>
      )}
    </section>
  );
}

function Waiting() {
  return (
    <>
      <div class="stats" aria-busy="true">
        {[1, 2, 3].map((n) => (
          <div key={n} class="skel public__wait" />
        ))}
      </div>
      <div class="visits__lists" aria-busy="true">
        {LISTS.map(([name]) => (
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
      <dl class="stats">
        {tiles.map(([label, n]) => (
          <div key={label} class="stats__item">
            <dt>{t(label)}</dt>
            <dd>{number.format(n)}</dd>
          </div>
        ))}
      </dl>
      <p class="note">{t("visits.note")}</p>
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
          <li key={value}>
            <span>{label(value)}</span>
            <span class="visits__n">{number.format(n)}</span>
          </li>
        ))}
        {others > 0 && (
          <li>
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
  return (
    <table class="visits__plays">
      <caption class="visits__name">{t("visits.plays")}</caption>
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
            <th scope="row">{clientType(type)?.name[locale] ?? type}</th>
            <td>{number.format(starts)}</td>
            <td>{number.format(solves)}</td>
            <td>{time(seconds)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
