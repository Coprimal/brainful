import type { ComponentChildren, ComponentType } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { useLocation } from "preact-iso";
import { ADMIN_OWNER, isCreationId, TITLE_MAX } from "../../core/creation.ts";
import type { Level, LevelFile } from "../../core/level.ts";
import type { LevelType } from "../../core/registry.ts";
import { openSignIn } from "../account/SignIn";
import { api } from "../api.ts";
import { DeleteDialog, useNewDraft } from "../create/actions.tsx";
import {
  type History,
  hashOf,
  NO_HISTORY,
  readStored,
  record,
  redo,
  type Stored,
  undo,
} from "../create/doc.ts";
import {
  creationsPath,
  type Draft,
  type DraftState,
  type DraftStatus,
  draftKey,
  openDraft,
} from "../create/draft.ts";
import { canPlay, EvalPanel } from "../create/EvalPanel";
import type { EditorModule, EditorResult } from "../create/editor.ts";
import { type CheckResult, openChecker } from "../create/evaluate.ts";
import { type Owner, useOwner } from "../create/owner.ts";
import {
  PublishDialog,
  type Subject,
  useLocalSite,
} from "../create/PublishDialog";
import { missingFor } from "../create/publish.ts";
import { TabTitle } from "../ui/TabTitle";
import "../create/create.css";
import "../create/strings.ts";
import { HelpDialog } from "../help/HelpDialog";
import { useLocale, useT } from "../i18n";
import { LevelShell } from "../level/LevelShell";
import { trialRun } from "../level/run-trial.ts";
import { defaultStore, removeText } from "../store/storage.ts";
import { type ClientType, clientType, type ViewProps } from "../types/registry";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import { LevelSkeleton } from "./LevelSkeleton";

/** /create/:id: the level editor; ?play=1: a test play of the level. */
export function Edit({ id = "" }: { id?: string }) {
  const t = useT();
  const owner = useOwner();
  const [turn, setTurn] = useState(0);
  if (!isCreationId(id)) return <Message>{t("edit.notFound")}</Message>;
  if (owner === undefined) return <Loading />;
  if (!owner) {
    return (
      <Message>
        {t("edit.guest")}
        <Button onClick={openSignIn}>{t("signIn.button")}</Button>
      </Message>
    );
  }
  // Another owner, or none: this draft is closed, never saved as theirs.
  return (
    <OpenLevel
      key={`${owner.id} ${id} ${turn}`}
      id={id}
      owner={owner}
      onReload={() => setTurn(turn + 1)}
    />
  );
}

/** Stays while the page scrolls; without `children`, only the way back. */
function TopBar({ children }: { children?: ComponentChildren }) {
  const t = useT();
  return (
    <div class="edit__top">
      <a
        class="edit__back btn btn--icon btn--md btn--ghost"
        href="/create"
        aria-label={t("common.back")}
        data-tip={t("common.back")}
      >
        <Icon name="back" size={16} />
      </a>
      {children}
    </div>
  );
}

/** Where there is no level to show: why, and what can be done. */
function Message({ children }: { children: ComponentChildren }) {
  return (
    <section class="page-body">
      <TopBar />
      <div class="edit__message">{children}</div>
    </section>
  );
}

/** The page's shape until the level is here; `children` go below. */
function Loading({ children }: { children?: ComponentChildren }) {
  const t = useT();
  const { query } = useLocation();
  if (query.play === "1") return <LevelSkeleton />;
  return (
    <section class="page-body" aria-busy="true">
      <TopBar />
      <div class="skel-level__stage">
        <span class="skel skel--board" />
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      </div>
      {children}
    </section>
  );
}

/** The admin's way back in: there is no player to sign in as. */
function AdminLink() {
  const t = useT();
  return (
    <a class="btn btn--secondary btn--sm" href="/admin">
      {t("save.toAdmin")}
    </a>
  );
}

function useDraft(id: string, player: string): [Draft, DraftState] {
  const [draft] = useState(() =>
    openDraft({
      id,
      player,
      fetch,
      store: defaultStore(),
      locks: navigator.locks,
      now: Date.now,
      page: window,
    }),
  );
  const [state, setState] = useState(draft.state);
  useLayoutEffect(() => {
    const update = () => setState(draft.state());
    update();
    const stop = draft.subscribe(update);
    return () => {
      stop();
      draft.close();
    };
  }, []);
  return [draft, state];
}

/** The type's editor; null until it is here. */
function useEditor(client: ClientType | undefined) {
  const [editor, setEditor] = useState<EditorModule | "failed" | null>(null);
  const load = () => {
    setEditor(null);
    client?.editor?.().then(setEditor, () => setEditor("failed"));
  };
  useEffect(load, [client]);
  return { editor, load };
}

/** Keyed by the owner and the level: one open draft, also in a test play. */
function OpenLevel({
  id,
  owner,
  onReload,
}: {
  id: string;
  owner: Owner;
  /** Opens the draft again. */
  onReload(): void;
}) {
  const t = useT();
  const play = useLocation().query.play === "1";
  const [draft, state] = useDraft(id, owner.id);
  const { loaded, status, type } = state;
  const client = type === null ? undefined : clientType(type);
  const { editor, load } = useEditor(client);

  if (status === "gone" && !loaded) {
    return <Message>{t("edit.notFound")}</Message>;
  }
  if (type !== null && !client?.editor) {
    return <Message>{t("create.noEditor")}</Message>;
  }
  if (editor === "failed") {
    return (
      <Message>
        {t("edit.loadFailed")}
        <Button variant="secondary" size="sm" onClick={load}>
          {t("check.retry")}
        </Button>
      </Message>
    );
  }
  if (client && editor && state.doc !== undefined) {
    return (
      <Editor
        {...{ draft, state, id, owner, play, client, editor, onReload }}
      />
    );
  }
  if (status === "signed-out") {
    return owner.id === ADMIN_OWNER ? (
      <Message>
        {t("save.adminEndedFirst")}
        <AdminLink />
      </Message>
    ) : (
      <Message>
        {t("save.signedOutFirst")}
        <Button onClick={openSignIn}>{t("signIn.button")}</Button>
      </Message>
    );
  }
  // Another tab took it before the first load was done.
  if (status === "elsewhere") {
    return (
      <Message>
        {t("save.elsewhere")}
        <Button onClick={draft.editHere}>{t("save.editHere")}</Button>
      </Message>
    );
  }
  return (
    <Loading>
      {status === "offline" && (
        <p class="note" role="status">
          {t("save.notLoaded")}
        </p>
      )}
    </Loading>
  );
}

/** Not when `gone`: the draft would keep the edit, but nobody could save it. */
const takesEdits = ({ loaded, status }: DraftState) =>
  loaded && status !== "elsewhere" && status !== "gone";

/** One undo step or edit: from the level now to the next one. */
type Step = { level: unknown; history: History };

function Editor({
  draft,
  state,
  id,
  owner,
  play,
  client,
  editor,
  onReload,
}: {
  draft: Draft;
  state: DraftState;
  id: string;
  owner: Owner;
  play: boolean;
  client: ClientType;
  editor: EditorModule;
  onReload(): void;
}) {
  const t = useT();
  const locale = useLocale();
  const { route } = useLocation();
  const [helpOpen, setHelpOpen] = useState(false);
  /** While the dialog is there, also hidden: the level takes no edits. */
  const [publishing, setPublishing] = useState<Subject | null>(null);
  const locked = useRef(false);
  locked.current = publishing !== null;
  const local = useLocalSite();

  // The document as this page last read or wrote it, with its undo steps. When
  // the draft holds another one, it was replaced from outside.
  const work = useRef<{
    doc: unknown;
    stored: Stored | null;
    history: History;
  }>({ doc: undefined, stored: null, history: NO_HISTORY });
  if (work.current.doc !== state.doc) {
    const stored = readStored(state.doc, editor);
    work.current = { doc: state.doc, stored, history: NO_HISTORY };
  }
  const { stored, history } = work.current;
  const level = stored?.level;
  const found = useMemo(
    () => (stored ? editor.toData(stored.level) : null),
    [level],
  );
  const data = found && "data" in found ? found.data : undefined;

  const write = (doc: Stored, history: History) => {
    work.current = { doc, stored: doc, history };
    draft.edit({ doc });
  };
  /** Reads no props: several edits may come before the next render. */
  const change = (next: (now: Step) => Step | null) => {
    const { stored, history } = work.current;
    if (!stored || locked.current || !takesEdits(draft.state())) return;
    const step = next({ level: stored.level, history });
    if (step) write({ level: step.level }, step.history);
  };
  const back = () => change((now) => undo(now.history, now.level));
  const forth = () => change((now) => redo(now.history, now.level));

  const readOnly = state.status === "gone";
  const { result, retry } = useCheck(state.type ?? "", level, found, readOnly);

  useEffect(() => {
    if (play) return; // the shell has its own keys
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey)) return;
      if (e.defaultPrevented || e.altKey || e.isComposing) return;
      const at = e.target instanceof Element ? e.target : document.body;
      if (at.closest(TEXT_FIELD) || document.querySelector("[aria-modal]")) {
        return;
      }
      e.preventDefault();
      if (e.shiftKey) forth();
      else back();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [play]);

  // A test play was asked for and cannot be: back to the editor's address, or
  // it would open by itself after a later edit. Nor while publishing (the
  // browser's Forward): the dialog has to stay until it has its answer.
  const playable = data !== undefined && canPlay(result) && !publishing;
  const noPlay =
    play &&
    !playable &&
    (readOnly || !data || result !== null || publishing !== null);
  const address = `/create/${id}`;
  useEffect(() => {
    if (noPlay) route(address, true);
  }, [noPlay]);

  const title = state.title.trim() || t("create.untitled");
  if (play && playable) {
    const difficulty =
      result?.status === "fine" ? result.rating.difficulty : null;
    return (
      <TestPlay
        level={{
          id,
          type: state.type ?? "",
          difficulty: difficulty ?? "easy", // the shell shows only the run's
          credit: { name: owner.name },
          data,
        }}
        difficulty={difficulty}
        title={title}
        back={address}
        client={client}
        onSolve={(submission) => {
          const { stored, history } = work.current;
          if (!stored || !takesEdits(draft.state())) return;
          const solved = { hash: hashOf(data), submission };
          write({ level: stored.level, solved }, history);
        }}
      />
    );
  }
  if (play && !noPlay) return <LevelSkeleton />;

  const editable = takesEdits(state) && !publishing;
  const notice = <Notice {...{ draft, state, id, owner }} />;
  if (!stored || !found) {
    return (
      <Message>
        {notice}
        <Broken
          draft={draft}
          id={id}
          owner={owner}
          title={state.title}
          disabled={!editable}
          onStartOver={() => write({ level: editor.blank() }, NO_HISTORY)}
        />
      </Message>
    );
  }
  const missing = takesEdits(state)
    ? missingFor({
        found,
        result,
        solved: stored.solved !== undefined,
        titleError: state.titleError,
      })
    : (noticeOf(state, owner) ?? "save.notLoaded");
  const publish = () => {
    if (missing) toast(t(missing));
    else if (stored.solved && result?.status === "fine") {
      setPublishing({
        type: state.type ?? "",
        doc: state.doc,
        data,
        submission: stored.solved.submission,
        difficulty: result.rating.difficulty,
      });
    }
  };
  const Board = editor.default;
  return (
    <section class="page-body edit">
      <TopBar>
        <span class="edit__type">{client.name[locale]}</span>
        {!readOnly && (
          <>
            <Button
              variant="icon"
              icon="undo"
              label={t("common.undo")}
              data-tip={t("common.undo")}
              disabled={!editable || history.past.length === 0}
              onClick={back}
            />
            <Button
              variant="icon"
              icon="undo"
              class="edit__redo"
              label={t("edit.redo")}
              data-tip={t("edit.redo")}
              disabled={!editable || history.future.length === 0}
              onClick={forth}
            />
          </>
        )}
        <SavedState state={state} owner={owner} />
        <Button
          variant="ghost"
          icon="help"
          class="edit__help"
          data-tip={t("level.help")}
          onClick={() => setHelpOpen(true)}
        >
          <span>{t("level.help")}</span>
        </Button>
        {!readOnly && (
          <Button
            icon="play"
            class="edit__play"
            disabled={!editable || !playable}
            onClick={() => route(`${address}?play=1`)}
          >
            <span>{t("edit.play")}</span>
          </Button>
        )}
        {!readOnly && (
          <Button
            variant="secondary"
            icon="send"
            class="edit__publish"
            aria-disabled={missing !== null}
            data-tip={t(missing ?? "edit.publish")}
            onClick={publish}
          >
            <span>{t("edit.publish")}</span>
          </Button>
        )}
      </TopBar>
      <TabTitle text={`${client.name[locale]}: ${title}`} />
      <h1 class="sr-only">{`${client.name[locale]}: ${title}`}</h1>
      <TitleField draft={draft} state={state} disabled={!editable} />
      {/* Above a board that takes no edits. One that is being drawn on must
          not move, so there it comes below. */}
      {!editable && notice}
      <Board
        doc={stored.level}
        onChange={(next, how) =>
          change((now) => ({
            level: next,
            history: record(now.history, now.level, how?.join),
          }))
        }
        problems={"problems" in found ? found.problems : (found.notes ?? [])}
        second={result?.status === "several" ? result.second : null}
        single={result?.status === "fine"}
        locale={locale}
        disabled={!editable}
      />
      {editable && notice}
      {!readOnly && (
        <EvalPanel
          found={found}
          result={result}
          solved={stored.solved !== undefined}
          onRetry={retry}
        />
      )}
      {publishing && (
        <PublishDialog
          {...{ draft, id, owner, local, onReload }}
          subject={publishing}
          onClose={() => setPublishing(null)}
        />
      )}
      {helpOpen && (
        <HelpDialog
          guide={client.guide}
          typeName={client.name.en}
          complex={client.complexGuide}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </section>
  );
}

/** It has an undo of its own. */
const TEXT_FIELD =
  "input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable]";

/** The check of `level`, run again when it changes; null: no answer yet. */
function useCheck(
  type: string,
  level: unknown,
  found: EditorResult | null,
  off: boolean,
) {
  const [last, setLast] = useState<{ level: unknown; result: CheckResult }>();
  const asked = useRef<unknown>(undefined);
  const [checker] = useState(() =>
    openChecker((result) => setLast({ level: asked.current, result })),
  );
  const check = () => {
    if (off || !found || "problems" in found) return checker.stop();
    asked.current = level;
    const { data, solution } = found;
    checker.check({ type, data, solution });
  };
  useEffect(check, [level, off]);
  useEffect(() => () => checker.stop(), []);
  const retry = () => {
    setLast(undefined);
    check();
  };
  return { result: last && last.level === level ? last.result : null, retry };
}

function TitleField({
  draft,
  state,
  disabled,
}: {
  draft: Draft;
  state: DraftState;
  disabled: boolean;
}) {
  const t = useT();
  return (
    <div class="field">
      <div class="edit__label">
        <label for="level-title">{t("edit.name")}</label>
        {state.titleError && (
          <span id="title-rule" class="note note--error">
            {t("edit.nameRule", { n: String(TITLE_MAX) })}
          </span>
        )}
      </div>
      <input
        id="level-title"
        class="input"
        autocomplete="off"
        placeholder={t("create.untitled")}
        disabled={disabled}
        aria-invalid={state.titleError}
        aria-describedby={state.titleError ? "title-rule" : undefined}
        value={state.title}
        onInput={(e) => draft.edit({ title: e.currentTarget.value })}
      />
    </div>
  );
}

/** The sentence of a state that asks for something; else undefined. */
function noticeOf(
  { status, unsent }: DraftState,
  owner: Owner,
): string | undefined {
  if (status === "gone") return unsent ? "save.goneUnsent" : "save.gone";
  if (status === "signed-out" && owner.id === ADMIN_OWNER) {
    return "save.adminEnded";
  }
  const asks = ["conflict", "signed-out", "elsewhere", "refused"];
  return asks.includes(status) ? `save.${status}` : undefined;
}

const WORDS: Record<DraftStatus, string> = {
  loading: "common.loading",
  saved: "save.saved",
  unsaved: "save.saving",
  saving: "save.saving",
  offline: "save.offline",
  "signed-out": "save.not",
  conflict: "save.not",
  refused: "save.not",
  elsewhere: "save.locked",
  gone: "save.locked",
};

/** In a word or two, always on one spot; Notice says more. */
function SavedState({ state, owner }: { state: DraftState; owner: Owner }) {
  const t = useT();
  const { status, loaded } = state;
  const notice = noticeOf(state, owner);
  const waits = ["loading", "unsaved", "saving"].includes(status);
  const offline = status === "offline" && !loaded;
  const text = t(offline ? "save.notLoaded" : WORDS[status]);
  // Read out when it settles: not each "Saving…" while the player draws.
  const said = useRef("");
  if (!waits) said.current = notice ? t(notice) : text;
  return (
    <>
      <p class="edit__saved" aria-hidden="true">
        {text}
      </p>
      <p class="sr-only" role="status">
        {said.current}
      </p>
    </>
  );
}

/** What keeps the draft from being saved, and the ways out. */
function Notice({
  draft,
  state,
  id,
  owner,
}: {
  draft: Draft;
  state: DraftState;
  id: string;
  owner: Owner;
}) {
  const t = useT();
  const { busy, make } = useNewDraft();
  const text = noticeOf(state, owner);
  if (!text) return null;
  const { status, unsent } = state;
  const copy = () =>
    make("copy", async () => {
      const now = draft.state();
      if (!now.unsent)
        return api("POST", creationsPath(owner.id, `/${id}/copy`));
      // The server does not have the last edits: they are only here.
      const level = { type: now.type, ...draft.toSave() };
      const made = await api("POST", creationsPath(owner.id), level);
      // An edit made meanwhile is not in the new draft: this one keeps it.
      if (draft.state() === now) removeText(draftKey(id));
      return made;
    });
  const button = (label: string, onClick: () => void) => (
    <Button variant="secondary" size="sm" onClick={onClick}>
      {t(label)}
    </Button>
  );
  return (
    <div class="edit__notice">
      <p>{t(text)}</p>
      {status === "conflict" && button("save.keepMine", draft.keepMine)}
      {status === "conflict" && button("save.useOther", draft.useOther)}
      {status === "elsewhere" && button("save.editHere", draft.editHere)}
      {status === "signed-out" &&
        (owner.id === ADMIN_OWNER ? (
          <AdminLink />
        ) : (
          button("signIn.button", openSignIn)
        ))}
      {(status === "refused" ||
        (status === "gone" &&
          (unsent || state.serverStatus !== "removed"))) && (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy !== null}
          aria-busy={busy !== null}
          onClick={copy}
        >
          {t("create.copy")}
        </Button>
      )}
    </div>
  );
}

/** A document its type cannot read: nothing touches it until the player says. */
function Broken({
  draft,
  id,
  owner,
  title,
  disabled,
  onStartOver,
}: {
  draft: Draft;
  id: string;
  owner: Owner;
  title: string;
  disabled: boolean;
  onStartOver(): void;
}) {
  const t = useT();
  const { route } = useLocation();
  const [deleting, setDeleting] = useState(false);
  const deleted = async () => {
    await draft.close(); // may write its copy once more
    removeText(draftKey(id));
    route("/create", true);
  };
  return (
    <>
      <p role="alert">{t("edit.broken")}</p>
      <div class="row">
        <Button size="sm" disabled={disabled} onClick={onStartOver}>
          {t("edit.startOver")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => setDeleting(true)}
        >
          {t("create.delete")}
        </Button>
      </div>
      {deleting && (
        <DeleteDialog
          id={id}
          owner={owner.id}
          title={title}
          onDeleted={deleted}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
}

type Parts = { core: LevelType; View: ComponentType<ViewProps> };

/** The level as players will see it; nothing is earned or counted. */
function TestPlay(props: {
  level: LevelFile;
  /** Null when the check has none. */
  difficulty: LevelFile["difficulty"] | null;
  title: string;
  /** The editor's address. */
  back: string;
  client: ClientType;
  onSolve(submission: unknown): void;
}) {
  const t = useT();
  const { client, back } = props;
  // Once: the board and an open dialog depend on them staying the same.
  const [level] = useState(props.level);
  const [run] = useState(() =>
    trialRun({
      label: props.title,
      difficulty: props.difficulty,
      back,
      onSolve: props.onSolve,
    }),
  );
  const [parts, setParts] = useState<Parts | "failed" | null>(null);
  const load = () => {
    setParts(null);
    // Here and not with the page: the core registry brings zod.
    Promise.all([import("../../core/registry.ts"), client.view()]).then(
      ([{ levelType }, view]) => {
        const core = levelType(level.type);
        setParts(core ? { core, View: view.default } : "failed");
      },
      () => setParts("failed"),
    );
  };
  useEffect(load, []);
  useLayoutEffect(() => scrollTo(0, 0), []);
  const verify = useCallback(
    (submission: unknown) =>
      parts && parts !== "failed"
        ? // No type reads the number and day that only official levels have.
          parts.core.verify(level as Level, submission)
        : { ok: false },
    [parts],
  );

  if (parts === "failed") {
    return (
      <Message>
        {t("edit.loadFailed")}
        <div class="row">
          <Button variant="secondary" size="sm" onClick={load}>
            {t("check.retry")}
          </Button>
          <a class="btn btn--secondary btn--sm" href={back}>
            {t("level.backToEditor")}
          </a>
        </div>
      </Message>
    );
  }
  if (!parts) return <LevelSkeleton />;
  const { View } = parts;
  return (
    <LevelShell
      level={level}
      run={run}
      typeName={client.name}
      art={client.art}
      accent={client.accent}
      boardHint={!!client.boardHint}
      help={{
        guide: client.guide,
        complex: client.complexGuide,
        auto: () => false,
      }}
      verify={verify}
    >
      {(api) => <View level={level as Level} {...api} />}
    </LevelShell>
  );
}
