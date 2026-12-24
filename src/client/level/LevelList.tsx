import type { ComponentChildren } from "preact";
import type { LevelEntry } from "../../core/level.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { useGame } from "../store/game.ts";
import { clientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { DifficultyChip, ThreeDChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { levelCode } from "./code.ts";
import "./strings";

addMessages({
  en: {
    "list.play": "Play",
    "list.solved": "Solved",
    "list.timed": "Timed",
    "list.failed": "The levels could not load.",
    "list.retry": "Try again",
  },
  vi: {
    "list.play": "Chơi",
    "list.solved": "Đã giải",
    "list.timed": "Có tính thời gian",
    "list.failed": "Không tải được danh sách màn chơi.",
    "list.retry": "Thử lại",
  },
});

/** The list before its data: cards of the same shape, softly shimmering. */
export function ListSkeleton({ count }: { count: number }) {
  const t = useT();
  return (
    <ul class="lcards" aria-busy="true" aria-label={t("common.loading")}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} class="skel skel--card" />
      ))}
    </ul>
  );
}

export function LoadFailed({ onRetry }: { onRetry(): void }) {
  const t = useT();
  return (
    <div class="load-failed" role="alert">
      <p>{t("list.failed")}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t("list.retry")}
      </Button>
    </div>
  );
}

/** A small icon with our own tooltip (the native one is slow and plain). */
function Mark({
  label,
  class: cls,
  children,
}: {
  label: string;
  class?: string;
  children: ComponentChildren;
}) {
  return (
    <span class={cls ? `lcard__timed ${cls}` : "lcard__timed"}>
      {children}
      <span class="lcard__tip" aria-hidden="true">
        {label}
      </span>
    </span>
  );
}

/**
 * Level cards. Each is one plain anchor (a tap navigates at once): a header
 * strip in the type's soft accent with its art tile, its name and number
 * ("Balance #2") and its marks (difficulty, timed, favorite), then Play. The
 * art is the type's, never the level's board, so nothing is spoiled. A solved
 * level gets a green check and a dimmed card (full again on hover).
 */
export function LevelCards({ levels }: { levels: readonly LevelEntry[] }) {
  const t = useT();
  const locale = useLocale();
  const { solves, hearts } = useGame();
  return (
    <ul class="lcards">
      {levels.map((level, i) => {
        const type = clientType(level.type);
        const Art = type?.art;
        const done = Object.hasOwn(solves, level.id);
        return (
          <li
            key={level.id}
            class={done ? "lcard__item is-solved" : "lcard__item"}
            style={{ "--i": String(i) }}
          >
            <a
              class="lcard__card"
              href={`/play/${level.id}`}
              style={type ? { "--card-accent": type.accent } : undefined}
            >
              <span class="lcard__head">
                <span class="lcard__art">{Art && <Art size={48} />}</span>
                <span class="lcard__meta">
                  <span class="lcard__type">
                    {type && `${type.name[locale]} `}
                    <span class="lcard__no">{levelCode(level)}</span>
                  </span>
                  <span class="lcard__chips">
                    <DifficultyChip difficulty={level.difficulty} />
                    {type?.is3d && <ThreeDChip />}
                    {level.timeLimit !== undefined && (
                      <Mark label={t("list.timed")}>
                        <Icon name="clock" size={16} title={t("list.timed")} />
                      </Mark>
                    )}
                    {hearts.includes(level.id) && (
                      <Mark label={t("level.favorite")} class="is-heart">
                        <Icon
                          name="heart"
                          size={16}
                          filled
                          title={t("level.favorite")}
                        />
                      </Mark>
                    )}
                  </span>
                </span>
                {done && <span class="lcard__sr">{t("list.solved")}</span>}
              </span>
              <span class="lcard__body">
                <span class="lcard__play">
                  {t("list.play")}
                  <Icon name="next" size={14} class="lcard__go" />
                </span>
              </span>
            </a>
            {done && (
              <span class="lcard__done" aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
