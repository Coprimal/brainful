import { useEffect, useState } from "preact/hooks";
import { api } from "../api.ts";
import { addMessages, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { LoadFailed } from "../level/LevelList";
import { formatClock } from "../level/Timer";
import { isRecord } from "../store/guest.ts";
import "./boards.css";

addMessages({
  en: {
    "boards.empty": "Nobody is here yet. Be the first!",
    "boards.you": "You",
  },
  vi: {
    "boards.empty": "Chưa có ai ở đây. Hãy là người đầu tiên!",
    "boards.you": "Bạn",
  },
});

/** The boards of the API: stars, or milliseconds for "daily". */
export type BoardName = "stars-week" | "stars-all" | "daily";
export type BoardRow = { rank: number; nickname: string; value: number };

function readRow(v: unknown): BoardRow[] {
  if (!isRecord(v)) return [];
  const { rank, nickname, value } = v;
  return typeof rank === "number" &&
    typeof nickname === "string" &&
    typeof value === "number"
    ? [{ rank, nickname, value }]
    : [];
}

/** The last answers of this visit: shown at once, then brought up to date. */
const seen = new Map<BoardName, BoardRow[]>();

/** A board's rows; undefined until they are here. */
export function useBoard(name: BoardName) {
  const [state, setState] = useState<{ name: BoardName; rows?: BoardRow[] }>({
    name,
  });
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    api("GET", `/api/boards/${name}`)
      .then((raw) => {
        const list = isRecord(raw) && Array.isArray(raw.entries);
        const rows = list ? (raw.entries as unknown[]).flatMap(readRow) : [];
        seen.set(name, rows);
        if (live) setState({ name, rows });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [name, tries]);
  // Never another board's rows under this one's name.
  const rows = (state.name === name && state.rows) || seen.get(name);
  return { rows, failed, retry: () => setTries(tries + 1) };
}

/** Stars, or a time on the daily board. */
export function BoardValue({
  name,
  value,
}: {
  name: BoardName;
  value: number;
}) {
  return name === "daily" ? (
    <span class="board__time">{formatClock(value / 1000)}</span>
  ) : (
    <Stars n={value} />
  );
}

/**
 * Rank, nickname and value; `mine` is the player's own row. All of it has to
 * match: the board may be older, with somebody else at that rank.
 */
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
  const isMine = (row: BoardRow) =>
    row.rank === mine?.rank &&
    row.nickname === mine.nickname &&
    row.value === mine.value;
  return (
    <ol class="board">
      {rows.map((row) => (
        <li
          key={row.rank}
          class="board__row"
          data-top={row.rank <= 3 ? row.rank : undefined}
          data-mine={isMine(row) || undefined}
        >
          <span class="board__rank">{row.rank}</span>
          <span class="board__name">
            {row.nickname}
            {isMine(row) && <span class="chip">{t("boards.you")}</span>}
          </span>
          <BoardValue name={name} value={row.value} />
        </li>
      ))}
    </ol>
  );
}

/** The whole board, with its waiting, empty and failed looks. */
export function Board({ name, mine }: { name: BoardName; mine?: BoardRow }) {
  const t = useT();
  const { rows, failed, retry } = useBoard(name);
  if (!rows && failed) return <LoadFailed onRetry={retry} />;
  if (!rows) {
    return (
      <div class="board" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} class="skel board__row board__row--wait" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) return <p class="note">{t("boards.empty")}</p>;
  return <BoardRows name={name} rows={rows} mine={mine} />;
}
