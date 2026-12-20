import { useT } from "../i18n";
import { Icon } from "./Icon";
import "./ui.css";

export type Difficulty = "easy" | "medium" | "hard";

export function DifficultyChip({ difficulty }: { difficulty: Difficulty }) {
  const t = useT();
  return (
    <span class={`chip chip--${difficulty}`}>
      {t(`difficulty.${difficulty}`)}
    </span>
  );
}

function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const m = Math.floor(whole / 60);
  const s = String(whole % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** "Timed" chip; `seconds` (the limit) is optional. */
export function TimedChip({ seconds }: { seconds?: number }) {
  const t = useT();
  return (
    <span class="chip chip--timed">
      <Icon name="clock" size={14} />
      {seconds !== undefined && (
        <span class="chip__time">{formatTime(seconds)}</span>
      )}
      {t("timed")}
    </span>
  );
}
