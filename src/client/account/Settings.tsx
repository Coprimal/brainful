import { useEffect, useRef, useState } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import { lazyPage } from "../lazy";
import { useModal } from "../modal";
import type { Me } from "../store/account.ts";
import { useMe } from "../store/game.ts";
import { Icon } from "../ui/Icon";
import "./settings.css";

addMessages({
  en: {
    "settings.title": "Settings",
    "settings.profile": "Profile",
    "settings.security": "Security",
    "settings.preferences": "Preferences",
  },
  vi: {
    "settings.title": "Cài đặt",
    "settings.profile": "Hồ sơ",
    "settings.security": "Bảo mật",
    "settings.preferences": "Tuỳ chọn",
  },
});

const PARTS = ["profile", "security", "preferences"] as const;
type Part = (typeof PARTS)[number];

/** The part that shows, while the dialog is open. */
let open: Part | null = null;
const listeners = new Set<(open: Part | null) => void>();
function setOpen(next: Part | null) {
  open = next;
  for (const listener of listeners) listener(next);
}

/** Opens the settings, from any page. A guest has only the preferences. */
export const openSettings = (part: Part = "profile") => setOpen(part);

/** Once in the app: the dialog, while it is open. */
export function Settings() {
  const me = useMe();
  const [shown, setShown] = useState(open);
  useEffect(() => {
    listeners.add(setShown);
    setShown(open);
    return () => {
      listeners.delete(setShown);
    };
  }, []);
  const locked = !me && shown !== "preferences";
  // Signed out, here or in another tab: it stays closed after the next sign-in.
  useEffect(() => {
    if (shown && locked) setOpen(null);
  }, [shown, locked]);
  return (
    shown &&
    !locked && (
      <SettingsDialog part={shown} me={me} onClose={() => setOpen(null)} />
    )
  );
}

/** In place of a part that loads. */
export function SettingsWait() {
  const t = useT();
  return (
    <div class="settings__wait" aria-busy="true">
      <span class="wait" role="status" aria-label={t("common.loading")}>
        <span class="spinner" />
      </span>
    </div>
  );
}

const SettingsProfile = lazyPage(
  () => import("./SettingsProfile").then((m) => m.SettingsProfile),
  SettingsWait,
);
const Security = lazyPage(
  () => import("./Security").then((m) => m.Security),
  SettingsWait,
);
const Preferences = lazyPage(
  () => import("./Preferences").then((m) => m.Preferences),
  SettingsWait,
);

function SettingsDialog({
  part,
  me,
  onClose,
}: {
  part: Part;
  /** Null: a guest. */
  me: Me | null;
  onClose(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  return (
    <div class="backdrop settings">
      <button
        type="button"
        class="backdrop__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={close}
      />
      <div
        ref={ref}
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="settings-title" class="dialog__title">
            {t("settings.title")}
          </h2>
          <button
            type="button"
            class="dialog__close"
            aria-label={t("common.close")}
            onClick={close}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        {me && (
          // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be this flex row
          <div
            class="segments settings__parts"
            role="group"
            aria-label={t("settings.title")}
          >
            {PARTS.map((p) => (
              <button
                key={p}
                type="button"
                class="segments__item"
                aria-pressed={p === part}
                onClick={() => setOpen(p)}
              >
                {t(`settings.${p}`)}
              </button>
            ))}
          </div>
        )}
        {/* Its own for each part, so each starts at its top */}
        <div key={part} class="dialog__body">
          {part === "profile" && me && <SettingsProfile key={me.id} me={me} />}
          {part === "security" && me && <Security key={me.id} me={me} />}
          {part === "preferences" && <Preferences />}
        </div>
      </div>
    </div>
  );
}
