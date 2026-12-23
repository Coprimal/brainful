import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { MAX_DRAFTS } from "../../core/creation.ts";
import type { Difficulty } from "../../core/level.ts";
import { api, isStatus } from "../api.ts";
import { type Locale, type Translate, useT } from "../i18n";
import type { ShareData } from "../level/Share";
import { useModal } from "../modal";
import { isRecord } from "../store/guest.ts";
import { removeText } from "../store/storage.ts";
import { clientType } from "../types/registry.ts";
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

/** "Challenge a friend": what is sent, the same text as on the level's page. */
export function challengeOf(
  level: {
    id: string;
    type: string;
    title: string;
    difficulty: Difficulty | null;
  },
  t: Translate,
  locale: Locale,
): ShareData {
  const { id, type, title, difficulty } = level;
  const name = clientType(type)?.name[locale] ?? type;
  return {
    text: t("share.challenge", {
      level: `${name} ${title || t("create.untitled")}`,
      difficulty: difficulty ? t(`difficulty.${difficulty}`) : "",
    }),
    url: `${location.origin}/play/${id}`,
  };
}

/** Asks before something that cannot be taken back, then does it. */
function AskDialog({
  heading,
  text,
  action,
  run,
  onDone,
  onClose,
}: {
  heading: string;
  text: string;
  /** The button's word. */
  action: string;
  run(): Promise<unknown>;
  onDone(): void;
  onClose(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await run();
    } catch {
      toast(t("common.failed"));
      return setBusy(false);
    }
    onDone();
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
        aria-labelledby="ask-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="ask-title" class="dialog__title">
            {heading}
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
          <p class="made__title">{text}</p>
        </div>
        <div class="dialog__footer">
          <Button variant="secondary" size="sm" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" disabled={busy} onClick={go}>
            {action}
          </Button>
        </div>
      </div>
    </div>
  );
}

type Ask = {
  id: string;
  /** The id of whose level it is. */
  owner: string;
  title: string;
  onClose(): void;
};

/** Asks, then deletes the draft, here and on the server. */
export function DeleteDialog({
  id,
  owner,
  title,
  onDeleted,
  onClose,
}: Ask & { onDeleted(): void }) {
  const t = useT();
  const remove = async () => {
    try {
      await api("DELETE", creationsPath(owner, `/${id}`));
    } catch (e) {
      if (!isStatus(e, 404)) throw e; // else deleted already, in another tab
    }
    removeText(draftKey(id));
  };
  return (
    <AskDialog
      heading={t("delete.title")}
      text={t("delete.text", { title: title || t("create.untitled") })}
      action={t("create.delete")}
      run={remove}
      onDone={onDeleted}
      onClose={onClose}
    />
  );
}

/** Asks, then takes a published level down. */
export function TakeDownDialog({
  id,
  owner,
  title,
  onTakenDown,
  onClose,
}: Ask & { onTakenDown(): void }) {
  const t = useT();
  const takeDown = async () => {
    try {
      await api("POST", creationsPath(owner, `/${id}/withdraw`));
    } catch (e) {
      // Else it is down already: the admin removed it meanwhile.
      if (!isStatus(e, 409)) throw e;
    }
  };
  return (
    <AskDialog
      heading={t("takeDown.title")}
      text={t("takeDown.text", { title: title || t("create.untitled") })}
      action={t("create.takeDown")}
      run={takeDown}
      onDone={onTakenDown}
      onClose={onClose}
    />
  );
}
