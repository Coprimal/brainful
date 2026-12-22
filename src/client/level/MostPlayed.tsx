import { useEffect, useState } from "preact/hooks";
import type { LevelEntry } from "../../core/level.ts";
import { api } from "../api.ts";
import { addMessages, useT } from "../i18n";
import { isRecord } from "../store/guest.ts";
import { DifficultyChip } from "../ui/Chip";
import { levelCode } from "./code.ts";

addMessages({
  en: {
    "played.title": "Most played",
    "played.one": "1 player",
    "played.many": "{n} players",
    "played.none": "Nobody has played here yet.",
  },
  vi: {
    "played.title": "Chơi nhiều nhất",
    "played.one": "1 người chơi",
    "played.many": "{n} người chơi",
    "played.none": "Chưa có ai chơi loại này.",
  },
});

type Played = { id: string; players: number };

function readPlayed(v: unknown): Played[] {
  return isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.players === "number"
    ? [{ id: v.id, players: v.players }]
    : [];
}

/**
 * The type's 5 levels with the most players, by the accounts that started them;
 * nothing when out of reach. `levels`: the type's own, once they are here.
 */
export function MostPlayed({
  type,
  levels,
}: {
  type: string;
  levels?: readonly LevelEntry[];
}) {
  const t = useT();
  const [played, setPlayed] = useState<Played[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api("GET", `/api/most-played?type=${type}`)
      .then((raw) => {
        const list = isRecord(raw) && Array.isArray(raw.entries);
        setPlayed(list ? (raw.entries as unknown[]).flatMap(readPlayed) : []);
      })
      .catch(() => setFailed(true));
  }, []);
  if (failed) return null;
  const rows =
    levels &&
    played?.flatMap(({ id, players }) => {
      const level = levels.find((l) => l.id === id);
      return level ? [{ level, players }] : [];
    });
  return (
    <section class="home__part">
      <h2 class="section-title">{t("played.title")}</h2>
      {!rows ? (
        <div class="board" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} class="skel board__row board__row--wait" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p class="note">{t("played.none")}</p>
      ) : (
        <ol class="board">
          {rows.map(({ level, players }) => (
            <li key={level.id}>
              <a class="board__row played" href={`/play/${level.id}`}>
                <span class="played__no">{levelCode(level)}</span>
                <DifficultyChip difficulty={level.difficulty} />
                <span class="played__count">
                  {players === 1
                    ? t("played.one")
                    : t("played.many", { n: String(players) })}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
