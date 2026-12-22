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
    "failed.title": "Most failed",
  },
  vi: {
    "played.title": "Chơi nhiều nhất",
    "played.one": "1 người chơi",
    "played.many": "{n} người chơi",
    "played.none": "Chưa có ai chơi loại này.",
    "failed.title": "Thua nhiều nhất",
  },
});

/** A level and how many accounts have played, or lost, it. */
type Count = { id: string; players: number };

const readCounts = (v: unknown): Count[] =>
  Array.isArray(v)
    ? v.flatMap((c) =>
        isRecord(c) && typeof c.id === "string" && typeof c.players === "number"
          ? [{ id: c.id, players: c.players }]
          : [],
      )
    : [];

/**
 * The type's 5 levels that the most accounts have started, and have lost (none
 * without a fail); nothing when out of reach. `levels`: the type's own, once
 * they are here.
 */
export function TypeStats({
  type,
  levels,
}: {
  type: string;
  levels?: readonly LevelEntry[];
}) {
  const t = useT();
  const [stats, setStats] = useState<{ played: Count[]; failed: Count[] }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api("GET", `/api/type-stats?type=${type}`)
      .then((raw) => {
        const { played, failed } = isRecord(raw) ? raw : {};
        setStats({ played: readCounts(played), failed: readCounts(failed) });
      })
      .catch(() => setFailed(true));
  }, []);
  if (failed) return null;
  return (
    <>
      <section class="home__part">
        <h2 class="section-title">{t("played.title")}</h2>
        {!stats || !levels ? (
          <div class="board" aria-busy="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} class="skel board__row board__row--wait" />
            ))}
          </div>
        ) : stats.played.length === 0 ? (
          <p class="note">{t("played.none")}</p>
        ) : (
          <LevelRows counts={stats.played} levels={levels} />
        )}
      </section>
      {stats && levels && stats.failed.length > 0 && (
        <section class="home__part">
          <h2 class="section-title">{t("failed.title")}</h2>
          <LevelRows counts={stats.failed} levels={levels} />
        </section>
      )}
    </>
  );
}

function LevelRows({
  counts,
  levels,
}: {
  counts: readonly Count[];
  levels: readonly LevelEntry[];
}) {
  const t = useT();
  return (
    <ol class="board">
      {counts.map(({ id, players }) => {
        const level = levels.find((l) => l.id === id);
        if (!level) return null;
        return (
          <li key={id}>
            <a class="board__row played" href={`/play/${id}`}>
              <span class="played__no">{levelCode(level)}</span>
              <DifficultyChip difficulty={level.difficulty} />
              <span class="played__count">
                {players === 1
                  ? t("played.one")
                  : t("played.many", { n: String(players) })}
              </span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}
