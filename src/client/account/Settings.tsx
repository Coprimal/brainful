import { useEffect, useRef, useState } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import { lazyPage } from "../lazy";
import { useModal } from "../modal";
import type { Me } from "../store/account.ts";
import { useMe } from "../store/game.ts";
import { Icon } from "../ui/Icon";
import "./settings.css";

addMessages({
  en: { "settings.title": "Settings" },
  vi: { "settings.title": "Cài đặt" },
});

let open = false;
const listeners = new Set<(open: boolean) => void>();
function setOpen(next: boolean) {
  open = next;
  for (const listener of listeners) listener(next);
}

/** Opens the signed-in player's settings, from any page. */
export const openSettings = () => setOpen(true);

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
  // Signed out, here or in another tab: it stays closed after the next sign-in.
  useEffect(() => {
    if (shown && !me) setOpen(false);
  }, [shown, me]);
  return (
    shown && me && <SettingsDialog me={me} onClose={() => setOpen(false)} />
  );
}

const SettingsProfile = lazyPage(
  () => import("./SettingsProfile").then((m) => m.SettingsProfile),
  () => {
    const t = useT();
    return (
      <div class="settings__wait" aria-busy="true">
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      </div>
    );
  },
);

function SettingsDialog({ me, onClose }: { me: Me; onClose(): void }) {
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
        <div class="dialog__body">
          <SettingsProfile key={me.id} me={me} />
        </div>
      </div>
    </div>
  );
}
