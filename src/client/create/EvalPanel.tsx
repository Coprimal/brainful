import { useLocale, useT } from "../i18n";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import type { EditorResult } from "./editor.ts";
import type { CheckResult } from "./evaluate.ts";
import "./create.css";
import "./strings.ts";

/** A test play is safe: the check got through this board. */
export const canPlay = (result: CheckResult | null) =>
  result?.status === "fine" || result?.status === "several";

/**
 * What the check says about the level. Always the same height, so the page
 * stays where it is while the answers come and go; a long one scrolls.
 */
export function EvalPanel({
  found,
  result,
  solved,
  onRetry,
}: {
  found: EditorResult;
  /** Null: not known yet, or `found` has problems. */
  result: CheckResult | null;
  /** The author has solved this very level. */
  solved: boolean;
  onRetry(): void;
}) {
  const t = useT();
  const locale = useLocale();
  const missing = "problems" in found ? found.problems : [];
  const notes = "problems" in found ? [] : (found.notes ?? []);
  const rating = result?.status === "fine" ? result.rating : undefined;
  const lines =
    missing.length > 0
      ? missing.map((p) => p.text[locale])
      : rating
        ? [rating.reason[locale]]
        : result
          ? [
              t(`check.${result.status}`),
              ...(result.status === "several" && result.second !== null
                ? [t("check.second")]
                : []),
            ]
          : [];

  // Read out once there is an answer, never "Checking…".
  const difficulty = rating && `${t(`difficulty.${rating.difficulty}`)}: `;
  const said = (difficulty ?? "") + lines.join(" ");

  return (
    <section class="check">
      <p class="sr-only" role="status">
        {said}
      </p>
      {lines.length === 0 && <p class="check__wait">{t("check.checking")}</p>}
      {canPlay(result) && (rating || solved) && (
        <div class="check__row">
          {rating && <DifficultyChip difficulty={rating.difficulty} />}
          {solved && (
            <span class="check__solved">
              <Icon name="check" size={14} />
              {t("check.solved")}
            </span>
          )}
        </div>
      )}
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {notes.map((note) => (
        <p key={note.text.en} class="note">
          {note.text[locale]}
        </p>
      ))}
      {result?.status === "failed" && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t("check.retry")}
        </Button>
      )}
      {!canPlay(result) && result?.status !== "failed" && (
        <p class={lines.length === 0 ? "note check__wait" : "note"}>
          {t("check.noPlay")}
        </p>
      )}
    </section>
  );
}
