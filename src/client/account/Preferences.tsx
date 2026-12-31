import { useState } from "preact/hooks";
import { HINT_PRICE, THEMES, type Theme } from "../../core/economy/rules.ts";
import type { Difficulty } from "../../core/level.ts";
import { previewTheme, useAdmin, useBoardTheme } from "../admin.ts";
import { addMessages, LANGUAGES, useT } from "../i18n";
import "../shop/strings.ts";
import { game, useGame } from "../store/game.ts";
import {
  DIFFICULTIES,
  prefs,
  type Switch,
  setPrefs,
  usePrefs,
} from "../store/prefs.ts";
import { Icon } from "../ui/Icon";
import { useLanguagePick } from "../ui/LanguageMenu";
import { toast } from "../ui/Toast";

addMessages({
  en: {
    "prefs.hideTimer": "Hide the timer",
    "prefs.hideTimerNote":
      "Levels with a time limit still show the time that is left.",
    "prefs.lessMotion": "Less motion",
    "prefs.lessMotionNote":
      "Also applies when your device asks for reduced motion.",
    "prefs.noVibration": "No vibration",
    "prefs.hideStats": "Hide stars and streak",
    "prefs.hideStatsNote": "In the top bar, while you are signed in.",
    "prefs.quickHint": "Use hints without asking",
    "prefs.quickHintNote":
      "A hint still costs {n} star, and the extra star for solving without hints is lost.",
    "prefs.shown": "Difficulties shown",
    "prefs.shownNote":
      "For level lists, random levels and the next level. Daily puzzles stay the same.",
    "prefs.oneStays": "At least one stays on.",
    "prefs.superhard": "Super hard levels",
    "prefs.superhardNote":
      "They take a long time and never have a time limit. Only some puzzle types have them.",
    "prefs.here": "These settings stay in this browser.",
    "prefs.themes": "Board theme",
  },
  vi: {
    "prefs.hideTimer": "Ẩn đồng hồ",
    "prefs.hideTimerNote": "Màn có giới hạn giờ vẫn hiện thời gian còn lại.",
    "prefs.lessMotion": "Giảm chuyển động",
    "prefs.lessMotionNote":
      "Cũng áp dụng khi thiết bị của bạn yêu cầu giảm chuyển động.",
    "prefs.noVibration": "Tắt rung",
    "prefs.hideStats": "Ẩn sao và chuỗi ngày",
    "prefs.hideStatsNote": "Ở thanh trên cùng, khi bạn đã đăng nhập.",
    "prefs.quickHint": "Dùng gợi ý không cần hỏi lại",
    "prefs.quickHintNote":
      "Mỗi gợi ý vẫn tốn {n} sao và vẫn làm mất sao thưởng giải không gợi ý.",
    "prefs.shown": "Độ khó hiển thị",
    "prefs.shownNote":
      "Áp dụng cho danh sách màn, màn ngẫu nhiên và màn tiếp theo. Câu đố hằng ngày không đổi.",
    "prefs.oneStays": "Luôn giữ ít nhất một mức.",
    "prefs.superhard": "Màn siêu khó",
    "prefs.superhardNote":
      "Cần nhiều thời gian suy nghĩ và không bao giờ tính giờ. Chỉ một số loại trò chơi có.",
    "prefs.here": "Các cài đặt này chỉ lưu trong trình duyệt này.",
    "prefs.themes": "Chủ đề bàn chơi",
  },
});

const canVibrate = () =>
  typeof navigator.vibrate === "function" &&
  matchMedia("(pointer: coarse)").matches;

/** How the game looks and behaves, for guests too. */
export function Preferences() {
  const t = useT();
  return (
    <>
      <div class="prefs__part">
        <PrefSwitch
          name="hideTimer"
          label={t("prefs.hideTimer")}
          note={t("prefs.hideTimerNote")}
        />
        <PrefSwitch
          name="lessMotion"
          label={t("prefs.lessMotion")}
          note={t("prefs.lessMotionNote")}
        />
        {canVibrate() && (
          <PrefSwitch name="noVibration" label={t("prefs.noVibration")} />
        )}
        <PrefSwitch
          name="hideStats"
          label={t("prefs.hideStats")}
          note={t("prefs.hideStatsNote")}
        />
        <PrefSwitch
          name="quickHint"
          label={t("prefs.quickHint")}
          note={t("prefs.quickHintNote", { n: String(HINT_PRICE) })}
        />
      </div>
      <Shown />
      <Language />
      <p class="note note--small">{t("prefs.here")}</p>
      <Themes />
    </>
  );
}

function PrefSwitch({
  name,
  label,
  note,
}: {
  name: Switch;
  label: string;
  note?: string;
}) {
  const on = usePrefs()[name];
  return (
    <div class="prefs__switch">
      <label class="switch">
        <input
          type="checkbox"
          role="switch"
          aria-checked={on}
          aria-describedby={note && `${name}-note`}
          checked={on}
          onChange={(e) => setPrefs({ [name]: e.currentTarget.checked })}
        />
        {label}
      </label>
      {note && (
        <p id={`${name}-note`} class="note note--small">
          {note}
        </p>
      )}
    </div>
  );
}

/** The difficulties to offer: any mix, never none. */
function Shown() {
  const t = useT();
  const { difficulties } = usePrefs();
  const [refused, setRefused] = useState(false); // the last one was pressed
  const toggle = (pressed: Difficulty) => {
    // As of now: two presses may come before the next render.
    const on = prefs().difficulties;
    const next = DIFFICULTIES.filter((d) => on.includes(d) !== (d === pressed));
    setRefused(next.length === 0);
    if (next.length > 0) setPrefs({ difficulties: next });
  };
  return (
    <section class="prefs__part">
      <h3 class="prefs__title">{t("prefs.shown")}</h3>
      <div class="prefs__shown">
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be this flex row */}
        <div
          class="segments"
          role="group"
          aria-label={t("prefs.shown")}
          aria-describedby="shown-note"
        >
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              class="segments__item"
              aria-pressed={difficulties.includes(d)}
              onClick={() => toggle(d)}
            >
              <Icon name="check" size={14} />
              {t(`difficulty.${d}`)}
            </button>
          ))}
        </div>
        {/* Beside the buttons, so nothing moves when it shows */}
        <span class="note note--small" role="status">
          {refused && difficulties.length === 1 && t("prefs.oneStays")}
        </span>
      </div>
      <p id="shown-note" class="note note--small">
        {t("prefs.shownNote")}
      </p>
      <PrefSwitch
        name="superhard"
        label={t("prefs.superhard")}
        note={t("prefs.superhardNote")}
      />
    </section>
  );
}

/** The same choice as the globe in the top bar. */
function Language() {
  const t = useT();
  const { picked, pick } = useLanguagePick();
  return (
    <section class="prefs__part">
      <h3 class="prefs__title">{t("nav.language")}</h3>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be this grid */}
      <div
        class="segments prefs__languages"
        role="group"
        aria-label={t("nav.language")}
      >
        {LANGUAGES.map(({ code, name }) => (
          <button
            key={code}
            type="button"
            class="segments__item"
            lang={code}
            aria-pressed={code === picked}
            onClick={() => pick(code)}
          >
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}

const failed = (t: ReturnType<typeof useT>) => () => toast(t("common.failed"));

/** The board themes the player owns; nothing without one. Admin sees all. */
function Themes() {
  const t = useT();
  const admin = useAdmin();
  const { ledger, theme: over } = useGame();
  const theme = useBoardTheme();
  const owned = THEMES.filter((id) =>
    ledger.some((e) => e.id === `theme:${id}`),
  );
  if (!admin && owned.length === 0) return null;
  const choose = (id: Theme | null) => {
    const own = id === null || owned.includes(id);
    previewTheme(own ? null : { theme: id, over });
    if (own) game.setTheme(id).catch(failed(t));
  };
  return (
    <section class="prefs__part">
      <h3 class="prefs__title">{t("prefs.themes")}</h3>
      <div class="prefs__themes">
        {[null, ...(admin ? THEMES : owned)].map((id) => (
          <button
            key={id}
            type="button"
            class="prefs__theme"
            aria-pressed={theme === id}
            onClick={() => choose(id)}
          >
            <span
              class="prefs__swatch"
              data-board-theme={id ?? undefined}
              aria-hidden="true"
            >
              <i />
              <i />
              <i />
            </span>
            {t(`theme.${id ?? "default"}`)}
          </button>
        ))}
      </div>
    </section>
  );
}
