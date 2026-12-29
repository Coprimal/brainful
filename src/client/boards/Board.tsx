import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { api } from "../api.ts";
import { Avatar } from "../avatar/Avatar";
import { addMessages, type Translate, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { LoadFailed } from "../level/LevelList";
import { formatClock } from "../level/Timer";
import { isRecord } from "../store/guest.ts";
import { Pager } from "../ui/Pager";
import "./boards.css";

addMessages({
  en: {
    "boards.empty": "Nobody is here yet. Be the first!",
    "boards.you": "You",
    "boards.anonymous": "Anonymous player",
    "boards.opened": "Doors opened:",
  },
  vi: {
    "boards.empty": "Chưa có ai ở đây. Hãy là người đầu tiên!",
    "boards.you": "Bạn",
    "boards.anonymous": "Người chơi ẩn danh",
    "boards.opened": "Số cửa đã mở:",
  },
});

/**
 * The boards of the API: stars, milliseconds for "daily", a percentage for "iq",
 * a number of doors for "doors".
 */
export type BoardName = "stars-week" | "stars-all" | "daily" | "iq" | "doors";
/** `nickname` and `avatar` are empty for an anonymous player. */
export type BoardRow = {
  rank: number;
  nickname: string;
  avatar: string;
  value: number;
};

const shownName = (row: BoardRow, t: Translate) =>
  row.nickname || t("boards.anonymous");

function readRow(v: unknown): BoardRow[] {
  if (!isRecord(v)) return [];
  const { rank, nickname, avatar, value } = v;
  return typeof rank === "number" &&
    typeof nickname === "string" &&
    typeof value === "number"
    ? [
        {
          rank,
          nickname,
          avatar: typeof avatar === "string" ? avatar : "",
          value,
        },
      ]
    : [];
}

/** The tabs of /leaderboards, by their name in its URL. */
export const TABS: Record<string, BoardName> = {
  week: "stars-week",
  all: "stars-all",
  daily: "daily",
  iq: "iq",
  doors: "doors",
};

/** A page of /leaderboards; `type`: only the stars of that puzzle type. */
export function boardHref(tab: string, type?: string, page = 1) {
  const q = new URLSearchParams();
  if (tab !== "week") q.set("board", tab);
  if (type) q.set("type", type);
  if (page > 1) q.set("page", String(page));
  return `/leaderboards${q.size > 0 ? `?${q}` : ""}`;
}

const PAGE_SIZE = 50; // the same in src/worker/leaderboard.ts

/** `total`: the players on the whole board. */
type Page = { rows: BoardRow[]; total: number };

/** The last answers of this visit: shown at once, then brought up to date. */
const seen = new Map<string, Page>();

/**
 * A page of a board, of one puzzle type with `type`; `rows` is undefined until
 * they are here.
 */
export function useBoard(name: BoardName, type?: string, page = 1) {
  const board = `${name}?${type ? `type=${type}&` : ""}`;
  const key = `${board}page=${page}`;
  const [state, setState] = useState<{ board: string; key: string } & Page>();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    api("GET", `/api/boards/${key}`)
      .then((raw) => {
        const list = isRecord(raw) && Array.isArray(raw.entries);
        const rows = list ? (raw.entries as unknown[]).flatMap(readRow) : [];
        const total =
          isRecord(raw) && typeof raw.total === "number" ? raw.total : 0;
        seen.set(key, { rows, total });
        if (live) setState({ board, key, rows, total });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [key, tries]);
  // Never another page's rows under this one's number.
  const now = state?.key === key ? state : seen.get(key);
  // The pager stays while another page of the same board loads.
  const total =
    now?.total ?? (state?.board === board ? state.total : undefined);
  return {
    rows: now?.rows,
    total,
    failed,
    retry: () => setTries(tries + 1),
  };
}

/**
 * Stars, a time on the daily board, a percentage on the one of the IQ test, or a
 * plain number on the one of the doors.
 */
export function BoardValue({
  name,
  value,
}: {
  name: BoardName;
  value: number;
}) {
  const t = useT();
  if (name === "iq") return <span class="board__time">{value}%</span>;
  if (name === "doors") {
    return (
      <span class="board__time">
        <span class="sr-only">{t("boards.opened")} </span>
        {value}
      </span>
    );
  }
  return name === "daily" ? (
    <span class="board__time">{formatClock(value / 1000)}</span>
  ) : (
    <Stars n={value} />
  );
}

/**
 * Whether `row` is the player's own, `mine`. Rank, nickname and value have to
 * match: the board may be older, with somebody else at that rank. `mine` is as
 * the board shows it, so without a nickname for an anonymous player.
 */
const isMine = (row: BoardRow, mine: BoardRow | undefined) =>
  row.rank === mine?.rank &&
  row.nickname === mine.nickname &&
  row.value === mine.value;

/** Rank, avatar, name and value; `mine` is the player's own row. */
export function BoardRows({
  name,
  rows,
  mine,
}: {
  name: BoardName;
  rows: readonly BoardRow[];
  mine?: BoardRow;
}) {
  const t = useT();
  return (
    <ol class="board">
      {rows.map((row) => (
        <li
          key={row.rank}
          class="board__row"
          data-top={row.rank <= 3 ? row.rank : undefined}
          data-mine={isMine(row, mine) || undefined}
        >
          <span class="board__rank">{row.rank}</span>
          <Avatar id={row.avatar} />
          <span class="board__name" data-anonymous={!row.nickname || undefined}>
            <bdi>{shownName(row, t)}</bdi>
            {isMine(row, mine) && <span class="chip">{t("boards.you")}</span>}
          </span>
          <BoardValue name={name} value={row.value} />
        </li>
      ))}
    </ol>
  );
}

/**
 * How many stand on the podium, above the first page's rows: 3 on a small
 * screen, 5 on a wide one. The two between are in both; boards.css shows them
 * in one.
 */
const PODIUM = 3;
const PODIUM_WIDE = 5;

/** The podium: in order for screen readers, the first in the middle to see. */
function Podium({
  name,
  rows,
  mine,
}: {
  name: BoardName;
  rows: readonly BoardRow[];
  mine?: BoardRow;
}) {
  const t = useT();
  return (
    <ol class="podium">
      {rows.map((row) => (
        <li key={row.rank} class="podium__place" data-top={row.rank}>
          <span class="podium__icon">
            <Avatar id={row.avatar} size={row.rank === 1 ? 52 : 40} />
          </span>
          {isMine(row, mine) && <span class="chip">{t("boards.you")}</span>}
          <bdi class="podium__who" data-tip={shownName(row, t)}>
            <span
              class="podium__name"
              data-anonymous={!row.nickname || undefined}
            >
              {shownName(row, t)}
            </span>
          </bdi>
          <BoardValue name={name} value={row.value} />
          <span class="podium__step">{row.rank}</span>
        </li>
      ))}
    </ol>
  );
}

/** A page of the board, with its waiting, empty and failed looks. */
export function Board({
  name,
  type,
  page: asked,
  href,
  mine,
}: {
  name: BoardName;
  type?: string;
  page: number;
  href(page: number): string;
  mine?: BoardRow;
}) {
  const t = useT();
  const { rows: loaded, total, failed, retry } = useBoard(name, type, asked);
  // The own row may be older than a change in Settings: it is known by any name
  // the player had since the page opened, and shows the one they have now.
  const names = useRef(new Set<string>()).current;
  if (mine) names.add(mine.nickname);
  const rows = loaded?.map((row) =>
    mine &&
    names.has(row.nickname) &&
    isMine({ ...row, nickname: mine.nickname }, mine)
      ? mine
      : row,
  );
  const pages = Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE));
  const page = Math.min(pages, asked);
  useLayoutEffect(() => scrollTo(0, 0), [asked]);
  if (rows?.length === 0) return <p class="note">{t("boards.empty")}</p>;
  const top = rows?.filter((row) => row.rank <= PODIUM_WIDE) ?? [];
  const rest = rows?.filter((row) => row.rank > PODIUM) ?? [];
  const waiting =
    total === undefined
      ? 5
      : Math.min(PAGE_SIZE, total - (page - 1) * PAGE_SIZE) -
        (page === 1 ? PODIUM : 0);
  return (
    <>
      {top.length > 0 && <Podium name={name} rows={top} mine={mine} />}
      {rows ? (
        rest.length > 0 && <BoardRows name={name} rows={rest} mine={mine} />
      ) : failed ? (
        <LoadFailed onRetry={retry} />
      ) : (
        <>
          {page === 1 && <div class="skel podium--wait" />}
          <div class="board" aria-busy="true">
            {Array.from({ length: Math.max(0, waiting) }, (_, i) => (
              <div key={i} class="skel board__row board__row--wait" />
            ))}
          </div>
        </>
      )}
      <Pager page={page} pages={pages} href={href} />
    </>
  );
}
