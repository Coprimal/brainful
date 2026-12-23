import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { MAX_DRAFTS } from "../../core/creation.ts";
import { api, isStatus } from "../api.ts";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { isRecord } from "../store/guest.ts";
import { removeText } from "../store/storage.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import { creationsPath, draftKey } from "./draft.ts";
import "./strings.ts";

// What both pages do with whole drafts: make one, delete one.

/** Opens the draft a request makes. `busy` names the button it came from. */
export function useNewDraft() {
  const t = useT();
  const { route } = useLocation();
  const [busy, setBusy] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );
  /** `request` gives the server's `{ id }`. */
  const make = async (button: string, request: () => Promise<unknown>) => {
    setBusy(button);
    try {
      const made = await request();
      if (!isRecord(made) || typeof made.id !== "string") {
        throw new Error("no draft");
      }
      // Not when the player has moved on meanwhile.
      if (live.current) route(`/create/${made.id}`);
    } catch (e) {
      // No other 409 comes here: a level the admin removed has no "Copy".
      const text = isStatus(e, 409) ? "create.limit" : "common.failed";
      toast(t(text, { n: String(MAX_DRAFTS) }));
    }
    setBusy(null);
  };
  return { busy, make };
}

/** Asks, then deletes the draft, here and on the server. */
export function DeleteDialog({
  id,
  owner,
  title,
  onDeleted,
  onClose,
}: {
  id: string;
  /** The id of whose draft it is. */
  owner: string;
  title: string;
  onDeleted(): void;
  onClose(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await api("DELETE", creationsPath(owner, `/${id}`));
    } catch (e) {
      // 404: deleted already, in another tab.
      if (!isStatus(e, 404)) {
        toast(t("common.failed"));
        return setBusy(false);
      }
    }
    removeText(draftKey(id));
    onDeleted();
    close();
  };
  return (
    <div class="backdrop">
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
        aria-labelledby="delete-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="delete-title" class="dialog__title">
            {t("delete.title")}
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
          <p class="made__title">
            {t("delete.text", { title: title || t("create.untitled") })}
          </p>
        </div>
        <div class="dialog__footer">
          <Button variant="secondary" size="sm" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" disabled={busy} onClick={remove}>
            {t("create.delete")}
          </Button>
        </div>
      </div>
    </div>
  );
}
