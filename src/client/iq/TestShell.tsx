import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import type { Level } from "../../core/level.ts";
import type { VerifyResult } from "../../core/types/common.ts";
import { useBoardTheme } from "../admin.ts";
import { HelpDialog } from "../help/HelpDialog";
import { useLocale, useT } from "../i18n";
import { useFit } from "../level/fit.ts";
import { usePageKeys } from "../level/page-keys.ts";
import { ResetDialog } from "../level/ResetDialog";
import { clientType } from "../types/registry";
import { Button } from "../ui/Button";
import { Countdown } from "./clock";
import { Dots } from "./Dots";
import { useParts } from "./parts.ts";
import type { Running, TestState } from "./state.ts";
import { TestFoot } from "./TestFoot";
import { type Board, usePuzzle } from "./usePuzzle.ts";
import "../level/shell.css";
import "./iq.css";
import "./strings";

/** A test whose puzzle `n` runs. */
export type Playing = Extract<TestState, { running: Running }>;

type Props = {
  /** As it was when it came on the screen; keyed by its test and `n`. */
  puzzle: Playing;
  /** Its answer was refused before a reload: it has to be solved again. */
  wasRenewed: boolean;
  resending: boolean;
  /** The state is at a later puzzle, or without this test. */
  isPast: boolean;
  /** The outcome was seen. */
  onNext(): void;
  onGone(): void;
};

/** The level for a view and for `verify`: neither reads more than its board. */
const standIn = (type: string, { prompt, data }: Board): Level => ({
  id: "",
  type,
  difficulty: "medium",
  no: 0,
  credit: { name: "" },
  added: "",
  prompt: prompt ?? undefined,
  data,
});

const nothing = () => {};

/** Nothing outside the test has the focus: no dialog, not the site's bar. */
function isFocusFree(root: HTMLElement | null): boolean {
  if (document.querySelector("[aria-modal]")) return false;
  const at = document.activeElement;
  return !at || at === document.body || !!root?.contains(at);
}

/** One puzzle of the test, from its board to Next. */
export function TestShell(props: Props) {
  const { puzzle, wasRenewed, resending, isPast, onNext, onGone } = props;
  const { n, size } = puzzle;
  const { type, once } = puzzle.running;
  const t = useT();
  const locale = useLocale();
  const theme = useBoardTheme();
  const client = clientType(type);
  const Art = client?.art;
  const name = client?.name[locale] ?? type;
  const { parts, failed, retry } = useParts(type);
  const [helpOpen, setHelpOpen] = useState(false);
  const running = usePuzzle(puzzle, wasRenewed, isPast, helpOpen, onGone);
  const { phase, now, go, send, solvedBefore } = running;
  const { board, clock, standing, timeUp, renewed, lost } = running;
  const level = useMemo(() => standIn(type, board), [type, board]);

  const [resetKey, setResetKey] = useState(0);
  const [undoKey, setUndoKey] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [solved, setSolved] = useState<{ submission: unknown } | null>(() =>
    solvedBefore !== undefined && !once ? { submission: solvedBefore } : null,
  );
  const [resetOpen, setResetOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLDivElement>(null);

  const isPlay = phase.is === "play";
  const isRunning = isPlay || phase.is === "round";
  const asks = phase.is === "round" && phase.asks;
  const outcome = phase.is === "closed" ? phase.outcome : undefined;
  usePageKeys(boardRef, isPlay);
  useFit(boardRef, `${n}.${board.key}`, { isDone: !isPlay });

  const reset = () => {
    setResetKey((k) => k + 1);
    setCanUndo(false);
  };
  // Another board after the first: nothing of the old one stays.
  useEffect(() => {
    if (board.key === 0) return;
    setSolved(null);
    reset();
  }, [board.key]);
  // Closed for good: a board that is back must not open them again.
  useEffect(() => {
    if (isPlay) return;
    setSure(false);
    setResetOpen(false);
  }, [isPlay]);

  const submit = (submission: unknown): VerifyResult => {
    // A round's view never hears "wrong": it would tell how many are right.
    if (now.current.is !== "play" || !parts) return { ok: once };
    const right = parts.verify(level, submission).ok;
    if (once) go({ is: "round", submission, right, asks: false });
    else if (right) {
      setSolved({ submission });
      void send(submission, true);
    }
    return { ok: right || once };
  };
  const latest = useRef(submit);
  latest.current = submit;
  const onSubmit = useCallback((s: unknown) => latest.current(s), []);

  const handIn = () => {
    if (phase.is === "round") void send(phase.submission, phase.right);
  };
  // A view that is still open after its "ok" handed in by itself, with the
  // last answer: ask first. One that shows itself closed was told to.
  useEffect(() => {
    if (phase.is !== "round" || phase.asks) return;
    const root = viewRef.current?.firstElementChild;
    if (root?.getAttribute("data-state") === "play")
      go({ ...phase, asks: true });
    else handIn();
  }, [phase]);
  /**
   * Takes the last answer back. A full round is never open: a view may refuse
   * to change one that is right, or count it when a change is undone.
   */
  const toBoard = useRef(false);
  const change = () => {
    toBoard.current = true;
    setUndoKey(undoKey + 1);
    go({ is: "play" });
  };

  // The focus goes with the puzzle: to its start, to the button that is needed,
  // back to the board.
  useEffect(() => {
    if (isFocusFree(null)) rootRef.current?.focus({ preventScroll: true });
  }, []);
  const needs = phase.is === "closed" || phase.is === "stuck" || asks;
  useEffect(() => {
    const board = toBoard.current && isPlay;
    if (board) toBoard.current = false;
    if ((!needs && !board) || !isFocusFree(rootRef.current)) return;
    const to = board
      ? boardRef.current?.querySelector<HTMLElement>('[tabindex="0"]')
      : footRef.current?.querySelector<HTMLElement>(".btn--primary");
    to?.focus({ preventScroll: true });
  }, [phase]);

  const View = parts?.View;
  const isDim =
    outcome === undefined
      ? phase.is === "waiting" && phase.up
      : outcome === 0 && !solved;
  return (
    <section
      ref={rootRef}
      class="shell iq"
      style={client ? `--type-accent:${client.accent}` : undefined}
      tabIndex={-1}
      aria-labelledby="iq-now"
    >
      <header class="shell__bar">
        <div class="shell__bar-row">
          {Art && (
            <span class="shell__art">
              <Art size={36} />
            </span>
          )}
          <div class="shell__title">
            <div class="shell__name">
              <span class="shell__type">{name}</span>
            </div>
            <Dots
              size={size}
              n={n}
              done={
                outcome === undefined
                  ? puzzle.done
                  : [...puzzle.done, { type, outcome }]
              }
            />
          </div>
          <span class="shell__spacer" />
          {board.data !== null && (
            <Countdown
              key={clock.key}
              running={clock.running}
              stopped={!isRunning || standing}
              onUp={timeUp}
            />
          )}
          {client && (
            <Button
              variant="icon"
              icon="help"
              label={t("level.help")}
              data-tip={t("level.help")}
              onClick={() => setHelpOpen(true)}
            />
          )}
        </div>
      </header>
      <h1 id="iq-now" class="sr-only">
        {`${t("iq.progress", { n: String(n), size: String(size) })}: ${name}`}
      </h1>
      {board.prompt && <p class="shell__prompt">{board.prompt[locale]}</p>}
      <div class="shell__stage">
        {View && board.data !== null ? (
          <div
            ref={boardRef}
            class="shell__board"
            data-board-theme={theme ?? undefined}
            data-dim={isDim ? "" : undefined}
            data-hidden={standing ? "" : undefined}
            inert={!isPlay && !solved}
          >
            <div ref={viewRef} class={once ? "iq__once" : undefined}>
              {/* A round stays in play: its review shows only what is right */}
              <View
                key={board.key}
                level={level}
                locale={locale}
                mode={solved ? "review" : "play"}
                submission={solved?.submission ?? null}
                revealed={false}
                onSubmit={onSubmit}
                resetKey={resetKey}
                undoKey={undoKey}
                onCanUndo={setCanUndo}
                hintKey={0}
                onHintIdle={nothing}
                onRestart={nothing}
                paused={!isPlay || helpOpen || resetOpen}
              />
            </div>
          </div>
        ) : failed ? (
          <div class="iq__failed" role="alert">
            <p>{t("common.failed")}</p>
            <Button variant="secondary" onClick={retry}>
              {t("iq.again")}
            </Button>
          </div>
        ) : (
          <div class="skel-level__stage">
            <span class="skel skel--board" />
            <span class="wait" role="status" aria-label={t("common.loading")}>
              <span class="spinner" />
            </span>
          </div>
        )}
      </div>
      <TestFoot
        footRef={footRef}
        phase={phase}
        resending={resending || lost}
        renewed={renewed}
        canUndo={canUndo}
        sure={sure}
        onSure={setSure}
        onUndo={() => setUndoKey(undoKey + 1)}
        onReset={() => (canUndo ? setResetOpen(true) : reset())}
        onSkip={() => void send(null, false)}
        onHandIn={handIn}
        onChange={change}
        onNext={onNext}
      />
      {helpOpen && client && (
        <HelpDialog
          guide={client.guide}
          typeName={client.name.en}
          complex={client.complexGuide}
          clockRuns={isRunning && !standing}
          onClose={() => setHelpOpen(false)}
        />
      )}
      {resetOpen && isPlay && (
        <ResetDialog
          onClose={(confirmed) => {
            setResetOpen(false);
            if (confirmed) reset();
          }}
        />
      )}
    </section>
  );
}
