import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { ADMIN_OWNER, MAX_PUBLISHED_A_DAY } from "../../core/creation.ts";
import type { Difficulty } from "../../core/level.ts";
import { adminStatus, useAdmin } from "../admin.ts";
import { api } from "../api.ts";
import { useT } from "../i18n";
import { type ShareData, ShareSheet, systemShare } from "../level/Share";
import { useModal } from "../modal";
import { removeText } from "../store/storage.ts";
import { clientType } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { challengeOf } from "./actions.tsx";
import { creationsPath, type Draft, draftKey } from "./draft.ts";
import { Modes } from "./Modes";
import type { Owner } from "./owner.ts";
import {
  addedPath,
  failureOf,
  type Refusal,
  readDevAnswer,
  refusalOf,
  unsaved,
} from "./publish.ts";
import "./create.css";
import "./strings.ts";

/** The local site, where the admin can add main levels. */
export function useLocalSite(): boolean {
  const admin = useAdmin(); // nobody else asks the worker
  const [local, setLocal] = useState(false);
  useEffect(() => {
    if (!admin) return setLocal(false);
    adminStatus().then(
      (status) => setLocal(status.local === true),
      () => {},
    );
  }, [admin]);
  return local;
}

/** What is published. */
export type Subject = {
  type: string;
  /** The draft's document that all of this comes from. */
  doc: unknown;
  data: unknown;
  /** The author's own solve. */
  submission: unknown;
  difficulty: Difficulty;
};

/** `main`: Brainful's own levels, by the admin on the dev server. */
type Target = "community" | "main";

const FACTS: Record<Target, string[]> = {
  community: ["publish.public", "publish.final", "publish.nickname"],
  main: ["publish.mainPublic", "publish.mainStars", "publish.mainFinal"],
};

/**
 * Asks, publishes and says how it went. Closed while it publishes, it comes
 * back with the answer: it stays mounted, and the page takes no edits, until
 * `onClose` or `onReload`.
 */
export function PublishDialog(props: {
  draft: Draft;
  id: string;
  owner: Owner;
  subject: Subject;
  local: boolean;
  onClose(): void;
  /** Also closes it; the draft has to be opened again. */
  onReload(): void;
}) {
  const { draft, id, owner, onClose, onReload } = props;
  const t = useT();
  const { route } = useLocation();
  // As it was when the player asked for it: nothing changes under the dialog.
  const [subject] = useState(props.subject);
  const [title] = useState(() => draft.toSave().title);
  const [targets] = useState<Target[]>(() => [
    ...(props.local ? ["main" as const] : []),
    ...(owner.id === ADMIN_OWNER ? [] : ["community" as const]),
  ]);
  const [target, setTarget] = useState(targets[0]);
  const [step, setStep] = useState<"ask" | "busy" | "done">("ask");
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [shown, setShown] = useState(true);
  useEffect(() => setShown(true), [props.subject]); // "Publish" once more
  const [sharing, setSharing] = useState<ShareData | null>(null);
  /** The saved one; the draft itself may be closed by then. */
  const rev = useRef<number | undefined>(undefined);
  const closed = useRef(false);
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );
  const { type, data, submission, difficulty } = subject;

  const toCommunity = async (): Promise<Refusal | null> => {
    const path = creationsPath(owner.id, `/${id}/publish`);
    const body = { rev: rev.current, data, submission, difficulty };
    const refused = refusalOf(await api("POST", path, body));
    if (refused) return refused;
    await draft.close(); // it is no draft any more
    removeText(draftKey(id));
    setStep("done");
    return null;
  };

  const toMain = async (): Promise<Refusal | null> => {
    // First: the new file makes Vite load this page again.
    closed.current = true;
    await draft.close();
    const body = { type, data, difficulty };
    const answer = readDevAnswer(await api("POST", "/dev/levels", body));
    if ("text" in answer) return answer;
    if (live.current) route(addedPath(answer));
    return null;
  };

  const save = async (): Promise<Refusal | null> => {
    if (rev.current !== undefined) return null;
    const saved = await draft.flush();
    if (!saved.ok) return unsaved(saved.why, owner.id);
    if (draft.state().doc !== subject.doc) {
      return { text: "publish.stale", reload: true };
    }
    rev.current = saved.rev;
    return null;
  };

  const publish = async () => {
    setStep("busy");
    setRefusal(null);
    let refused = await save();
    if (!live.current) return; // the player has left: nothing is published
    try {
      refused ??= await (target === "main" ? toMain() : toCommunity());
    } catch (e) {
      refused = failureOf(e);
    }
    if (refused) {
      setRefusal(refused);
      setStep("ask");
    }
    setShown(true);
  };

  const close = () => {
    if (step === "busy") setShown(false);
    else if (step === "done") route("/create", true);
    else if (closed.current || refusal?.reload) onReload();
    else onClose();
  };

  if (sharing) {
    // In its place: two open dialogs would fight for the focus.
    return (
      <ShareSheet
        data={sharing}
        onShared={() => {}} // counts toward no badge
        onClose={() => setSharing(null)}
      />
    );
  }
  if (!shown) return null;

  const level = (
    <div class="publish__level">
      <p class="made__title">
        <bdi>{title || t("create.untitled")}</bdi>
      </p>
      <DifficultyChip difficulty={difficulty} />
    </div>
  );

  if (step === "done") {
    const data = challengeOf({ id, type, title, difficulty }, t);
    const share = async () => {
      if ((await systemShare(data)) === "none") setSharing(data);
    };
    return (
      <Frame
        heading={t("publish.done")}
        onClose={close}
        footer={() => (
          <>
            <Button variant="secondary" size="sm" onClick={share}>
              {t("publish.challenge")}
            </Button>
            <a class="btn btn--primary btn--sm" href={`/play/${id}`}>
              {t("publish.play")}
            </a>
          </>
        )}
      >
        {level}
        <p>
          <a href={`/play/${id}`}>{data.url}</a>
        </p>
        <p class="note">{t("publish.soon")}</p>
      </Frame>
    );
  }

  if (!target) {
    return (
      <Frame heading={t("edit.publish")} onClose={close}>
        <p>{t("publish.notHere")}</p>
      </Frame>
    );
  }

  const busy = step === "busy";
  const same = refusal?.same;
  const client = clientType(type);
  return (
    <Frame
      heading={t("edit.publish")}
      onClose={close}
      footer={(leave) => (
        <>
          <Button variant="secondary" size="sm" disabled={busy} onClick={leave}>
            {t(refusal?.reload ? "common.close" : "common.cancel")}
          </Button>
          <Button
            size="sm"
            disabled={busy || refusal?.reload}
            aria-busy={busy}
            onClick={publish}
          >
            {t(busy ? "publish.busyNow" : "edit.publish")}
          </Button>
        </>
      )}
    >
      {level}
      {targets.length > 1 && (
        <Modes
          label={t("publish.where")}
          modes={targets.map((id) => ({ id, name: t(`publish.${id}`) }))}
          value={target}
          disabled={busy || refusal?.reload === true}
          onChange={(next) => {
            setTarget(next);
            setRefusal(null);
          }}
        />
      )}
      <ul class="publish__facts">
        {FACTS[target].map((fact) => (
          <li key={fact}>{t(fact, { name: owner.name })}</li>
        ))}
      </ul>
      {refusal && (
        <div role="alert">
          <p class="note note--error">
            {t(refusal.text, { n: String(MAX_PUBLISHED_A_DAY) })}
            {same && (
              <>
                {" "}
                <a href={`/play/${same.id}`}>
                  {client && t(client.name)} #{same.no}
                </a>
              </>
            )}
          </p>
          {refusal.detail && <p class="note">{refusal.detail}</p>}
        </div>
      )}
    </Frame>
  );
}

function Frame({
  heading,
  children,
  footer,
  onClose,
}: {
  heading: string;
  children: ComponentChildren;
  /** `leave` closes the dialog. */
  footer?(leave: () => void): ComponentChildren;
  onClose(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  // A new heading: the button that had the focus is gone.
  useEffect(() => ref.current?.focus(), [heading]);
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
        class="dialog publish"
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="publish-title" class="dialog__title">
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
        <div class="dialog__body">{children}</div>
        {footer && <div class="dialog__footer">{footer(close)}</div>}
      </div>
    </div>
  );
}
