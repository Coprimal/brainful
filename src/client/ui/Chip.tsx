import type { Difficulty } from "../../core/level.ts";
import { useT } from "../i18n";
import { BLIND } from "../level/verdict.ts";
import { Icon } from "./Icon";
import "./ui.css";

export function DifficultyChip({ difficulty }: { difficulty: Difficulty }) {
  const t = useT();
  if (BLIND) return null;
  return (
    <span class={`chip chip--${difficulty}`}>
      {t(`difficulty.${difficulty}`)}
    </span>
  );
}

/** The level's number within its type, "#n"; read aloud as "Level n". */
export function LevelNo({ no }: { no: number }) {
  const t = useT();
  return (
    <span class="level-no">
      <span aria-hidden="true">#{no}</span>
      <span class="sr-only">{t("level.no", { n: String(no) })}</span>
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

/** The mark of a type played in 3D; `corner`: on the corner of its art tile. */
export function ThreeDChip({ corner }: { corner?: boolean }) {
  const t = useT();
  const chip = (
    <span class="chip chip--3d" data-tip={t("threeD")}>
      3D
    </span>
  );
  return corner ? <span class="corner-3d">{chip}</span> : chip;
}
