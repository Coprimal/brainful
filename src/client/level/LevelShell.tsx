import type { ComponentChildren } from "preact";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import {
  HINT_PRICE,
  TIME_BONUS_MS,
  TIME_PRICE,
} from "../../core/economy/rules.ts";
import type { Earned } from "../../core/economy/solve.ts";
import type { LevelFile, LocaleText } from "../../core/level.ts";
import type { VerifyResult } from "../../core/types/common.ts";
import { useBoardTheme } from "../admin.ts";
import { setBoardDone } from "../badges/unlock.ts";
import { usePlayCount } from "../count.ts";
import { HelpDialog } from "../help/HelpDialog";
import { type Locale, useLocale, useT } from "../i18n";
import { usePrefs } from "../store/prefs.ts";
import type { ClientType, ViewProps } from "../types/registry";
import { Button } from "../ui/Button";
import { DifficultyChip, LevelNo, ThreeDChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import { toast } from "../ui/Toast";
import { Celebrate } from "./Celebrate";
import { useFit } from "./fit.ts";
import { HintSheet, Stars } from "./Hints";
import { usePageKeys, useUndoKey } from "./page-keys.ts";
import { dropHint, keepHint, keptHint } from "./paid-hint.ts";
import { ResetDialog } from "./ResetDialog";
import type { PastSolve, Run, RunState } from "./run.ts";
import { type ShareData, ShareSheet, systemShare } from "./Share";
import { SolvedView } from "./SolvedView";
import { formatClock, Timer, useClock } from "./Timer";
import "./shell.css";
import "./strings";

type TopBarProps = {
  /** Undefined: the label alone names the level. */
  typeName?: string;
  /** The type's art tile, its logo in the bar. */
  art?: ClientType["art"];
  /** The list of this type's levels. */
  typeHref?: string;
  /** Null: no chip. */
  difficulty: LevelFile["difficulty"] | null;
  /** The type is played in 3D: a chip beside the difficulty. */
  is3d?: boolean;
  /** The level's number within its type, shown as "#n". */
  no?: number;
  /** What stands there for a level without a number. */
  label?: string;
  /** Who made it, under the label, after the difficulty. */
  by?: Run["by"];
  /** Where the back link leads on a page opened directly; else Home. */
  back?: string;
  /** The text of the back link, a message; else only its arrow. */
  backLabel?: string;
  /** The timer node (a <Timer /> in the shell). */
  timer: ComponentChildren;
  /** Among the player's favorites. */
  hearted?: boolean;
  onHeart?(): void;
  onHelp(): void;
  onShare?(): void;
  /** One more button, beside the guide's; on a phone it stays in the bar. */
  tool?: ComponentChildren;
  onFeedback?(): void;
  /** What that button says, a message; else "Feedback". */
  feedbackLabel?: string;
};

/** Back to the page before this one; a level opened directly has none, so its link is followed. */
function goBack(e: MouseEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  // Older browsers have no Navigation API.
  if (!(window.navigation?.canGoBack ?? history.length > 1)) return;
  e.preventDefault();
  e.stopPropagation(); // the router would follow the link
  history.back();
}

export function ShellTopBar(props: TopBarProps) {
  const t = useT();
  const Art = props.art;
  const chips = (
    <>
      {props.difficulty && <DifficultyChip difficulty={props.difficulty} />}
      {props.is3d && <ThreeDChip />}
    </>
  );
  return (
    <header class="shell__bar">
      <div class="shell__bar-row">
        {props.backLabel ? (
          <a
            class="btn btn--secondary btn--sm"
            href={props.back ?? "/"}
            onClick={goBack}
          >
            {t(props.backLabel)}
          </a>
        ) : (
          <a
            class="shell__back btn btn--icon btn--md btn--ghost"
            href={props.back ?? "/"}
            onClick={goBack}
            aria-label={t("common.back")}
            data-tip={t("common.back")}
          >
            <Icon name="back" size={20} />
          </a>
        )}
        {Art &&
          (props.by ? (
            // Its name is nowhere else in the bar
            <a
              class="shell__art"
              href={props.typeHref}
              aria-label={props.typeName}
              data-tip={props.typeName}
            >
              <Art size={36} />
            </a>
          ) : (
            <span class="shell__art">
              <Art size={36} />
            </span>
          ))}
        {props.by ? (
          <span class="shell__made">
            <span class="shell__made-title">{props.label}</span>
            <span class="shell__made-by">
              {chips}
              <span>{props.by.before}</span>
              {props.by.href ? (
                <a class="shell__author" href={props.by.href}>
                  {props.by.name}
                </a>
              ) : (
                <span>{props.by.name}</span>
              )}
            </span>
          </span>
        ) : (
          <div class="shell__title">
            <div class="shell__name">
              {props.typeName === undefined ? (
                <span class="shell__type">{props.label}</span>
              ) : (
                <a class="shell__type" href={props.typeHref}>
                  {props.typeName}
                </a>
              )}
              {props.no !== undefined ? (
                <LevelNo no={props.no} />
              ) : (
                props.typeName !== undefined &&
                props.label && <span class="level-no">{props.label}</span>
              )}
            </div>
            <div class="shell__chips">{chips}</div>
          </div>
        )}
        <span class="shell__spacer" />
        {props.timer}
        {/* On a phone these move to the bottom toolbar (.shell__more) */}
        <span class="shell__bar-tools">
          {props.onHeart && (
            <Button
              variant="icon"
              icon="heart"
              class={props.hearted ? "is-hearted" : undefined}
              aria-pressed={!!props.hearted}
              label={t("level.favorite")}
              data-tip={t("level.favorite")}
              onClick={props.onHeart}
            />
          )}
          {props.onShare && (
            <Button
              variant="icon"
              icon="share"
              label={t("level.share")}
              data-tip={t("level.share")}
              onClick={props.onShare}
            />
          )}
          <Button
            variant="icon"
            icon="help"
            class="shell__help"
            label={t("level.help")}
            data-tip={t("level.help")}
            onClick={props.onHelp}
          />
        </span>
        {props.tool}
        {/* Stays here on a phone too: the bottom toolbar is full */}
        {props.onFeedback && (
          <Button
            variant="icon"
            icon="flag"
            label={t(props.feedbackLabel ?? "feedback.title")}
            data-tip={t(props.feedbackLabel ?? "feedback.title")}
            onClick={props.onFeedback}
          />
        )}
      </div>
    </header>
  );
}

/** Buys 30 more seconds of a timed level. */
function MoreTime({ onClick }: { onClick(): void }) {
  const t = useT();
  return (
    <Button variant="secondary" size="sm" icon="clock" onClick={onClick}>
      {t("level.moreTime", { n: String(TIME_BONUS_MS / 1000) })}
      <Stars n={TIME_PRICE} />
    </Button>
  );
}

export function TimeUpCard({
  onPlayAgain,
  onMoreTime,
}: {
  onPlayAgain(): void;
  /** Absent without the stars for it, or when this play sells no time. */
  onMoreTime?(): void;
}) {
  const t = useT();
  return (
    <section class="card timeup anim-pop" role="alert">
      <h2 class="card__title">{t("level.timeUp")}</h2>
      <p>{t("level.timeUpText")}</p>
      <Button onClick={onPlayAgain}>{t("level.playAgain")}</Button>
      {onMoreTime && <MoreTime onClick={onMoreTime} />}
    </section>
  );
}

export function ReviewBadge() {
  const t = useT();
  return <span class="chip review-badge">{t("level.review")}</span>;
}

/** What the shell hands the board slot; spread most of it into the view. */
export type BoardApi = Pick<
  ViewProps,
  | "mode"
  | "submission"
  | "revealed"
  | "onSubmit"
  | "resetKey"
  | "undoKey"
  | "onCanUndo"
  | "hintKey"
  | "onHintIdle"
  | "onRestart"
  | "paused"
> & { locale: Locale };

/** The run's state; re-renders when it changes. */
function useRun(run: Run): RunState {
  const [state, setState] = useState(run.state);
  useEffect(() => {
    const update = () => setState(run.state());
    update();
    return run.subscribe(update);
  }, [run]);
  return state;
}

type ShellProps = {
  level: LevelFile;
  /** What this play reaches beyond the board; one object for the whole visit. */
  run: Run;
  /** The type's display name; the raw `type` shows when there is no entry. */
  typeName?: LocaleText;
  art?: ClientType["art"];
  accent?: string;
  is3d?: boolean;
  /** Hint draws on the board (bumps `hintKey`); else there are no hints. */
  boardHint?: boolean;
  /** The type's guide; "?" opens it, `auto`: open it at once (the type's first level). */
  help?: {
    guide: ClientType["guide"];
    complex?: boolean;
    auto(): boolean;
  };
  verify(submission: unknown): VerifyResult;
  /** The next level's ID in play order (the celebrate card links to it). */
  next?: string;
  /** The ID of an easier level, offered until this one is solved. */
  easier?: string;
  /** Straight to play, even when it was solved before. */
  replay?: boolean;
  /** Its plays go into the statistics; an author's test plays do not. */
  counted?: boolean;
  /** One more button for the top bar. */
  tool?: ComponentChildren;
  /** Under the solved card. `first`: it was never solved before this play. */
  afterSolve?: (first: boolean) => ComponentChildren;
  /** What the feedback button says, a message; else "Feedback". */
  feedbackLabel?: string;
  /** Admin mode only: a submission that solves the level, or null. */
  solution?: () => unknown;
  /** The board slot; empty until a type has a client entry. */
  children?: (api: BoardApi) => ComponentChildren;
};

/** Two presses closer than this pay one hint: a double click, a held key. */
const AGAIN_MS = 500;

export function LevelShell({
  level,
  run,
  typeName,
  art,
  accent,
  is3d,
  boardHint,
  help,
  verify,
  next,
  easier,
  replay,
  counted,
  tool,
  afterSolve,
  feedbackLabel,
  solution,
  children,
}: ShellProps) {
  const t = useT();
  const locale = useLocale();
  const { hearted, hintsTaken, balance, solvedBefore } = useRun(run);
  const theme = useBoardTheme();
  const { hideTimer, quickHint } = usePrefs();
  // Solved before (and still a solution): the level opens on that board.
  const [past, setPast] = useState<PastSolve | undefined>(() => {
    const solve = replay ? undefined : run.past();
    return solve && verify(solve.submission).ok ? solve : undefined;
  });
  const [resetKey, setResetKey] = useState(0);
  const [runKey, setRunKey] = useState(0); // restarts the clock
  const [undoKey, setUndoKey] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  // Counts every Hint press; never goes back, so a reset never fires a hint.
  const [hintKey, setHintKey] = useState(0);
  const [hintIdle, setHintIdle] = useState(false); // the next one shows nothing new
  const [hintOpen, setHintOpen] = useState(false);
  const [paying, setPaying] = useState(false); // a hint used without asking
  const payingNow = useRef(false); // the same, before the next render too
  const lastAsk = useRef(0);
  const [resetOpen, setResetOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // On this board, since the last reset; with `maxHints` a reset leaves it.
  const hintsUsed = useRef(0);
  const unshown = useRef(0); // with `maxHints`: the hint paid but not shown yet
  // With `maxHints`: the hint whose answer never came, also before a reload.
  const [kept] = useState(() => (run.maxHints ? keptHint(level.id) : 0));
  const lost = useRef(kept);
  const hintBoard = useRef<number | null>(null);
  const [solved, setSolved] = useState<unknown>(past?.submission);
  const [done, setDone] = useState(!!past);
  const [earned, setEarned] = useState<Earned | null>();
  const [extra, setExtra] = useState(0); // seconds bought in this play
  const [sharing, setSharing] = useState<ShareData | null>(null);
  const [systemSharing, setSystemSharing] = useState(false); // the phone's own sheet
  // Admin's solution on the board (null: hidden). Never counts as a solve.
  const [revealed, setRevealed] = useState<unknown>(null);
  const showing = revealed !== null;
  const [helpOpen, setHelpOpen] = useState(() => !past && !!help?.auto());
  // The clock starts only after an auto-opened guide is closed.
  const [started, setStarted] = useState(!helpOpen);

  const limit =
    level.timeLimit === undefined ? undefined : level.timeLimit + extra;
  // The clock waits while the guide is open, and halts by itself at the limit,
  // until "Play again".
  const seconds = useClock(
    done || showing || !started || helpOpen,
    runKey,
    limit,
  );
  const timeUp = !done && !showing && limit !== undefined && seconds >= limit;
  // Out of time closes these dialogs for good: more time must not reopen them.
  useEffect(() => {
    if (!timeUp) return;
    setHintOpen(false);
    setResetOpen(false);
  }, [timeUp]);

  // The play starts when its clock does; the solve and extra time name it.
  const playing = started && !done && !showing;
  usePlayCount(level.type, runKey, {
    playing: !!counted && playing,
    timeUp,
    done,
    levelId: solvedBefore || run.page ? undefined : level.id,
  });
  const boardRef = useRef<HTMLDivElement>(null);
  usePageKeys(boardRef, playing && !timeUp);
  useFit(boardRef, level.id, {
    sellsTime: !!run.extendTime && limit !== undefined,
    isDone: done || showing,
  });
  const undo = () => canUndo && setUndoKey((k) => k + 1);
  useUndoKey(undo, playing && !timeUp);
  const play = useRef<Promise<string>>(undefined);
  const guideMs = useRef(0); // of this play, with the guide open
  const first = useRef(false); // as the play started: saving its solve ends it
  useEffect(() => {
    if (!playing) return;
    first.current = !solvedBefore;
    run.markPlayed();
    guideMs.current = 0;
    play.current = run.start();
  }, [playing, runKey]);
  // The server's clock goes on meanwhile: the solve says how long that was.
  const reading = helpOpen && playing && !timeUp;
  useEffect(() => {
    if (!reading) return;
    const from = Date.now();
    return () => {
      guideMs.current += Math.max(0, Date.now() - from);
    };
  }, [reading]);
  // A badge's party waits for the solve: never over a running puzzle.
  useEffect(() => {
    if (!done || !run.badges) return;
    // After the sheen, so what the solve unlocks joins a badge that waited.
    const timer = setTimeout(() => setBoardDone(true), 1500);
    return () => {
      clearTimeout(timer);
      setBoardDone(false);
    };
  }, [done]);
  const touched = useRef(false);
  /** The player plays this level: told once per page. */
  const touch = useCallback(() => {
    if (touched.current) return;
    touched.current = true;
    run.tried?.();
  }, [run]);
  // Whether what the board reports is the player's own: not on a solved board
  // or the admin's solution, nor what is left of those as play begins again. A
  // board clears that within a few renders, before anybody can move.
  const own = useRef(false);
  const review = done || showing;
  if (review) own.current = false;
  useEffect(() => {
    if (review) return;
    const timer = setTimeout(() => {
      own.current = true;
    }, 100);
    return () => clearTimeout(timer);
  }, [review]);
  const onCanUndo = useCallback(
    (can: boolean) => {
      setCanUndo(can);
      if (can && own.current) touch();
    },
    [touch],
  );
  /** Not waited for: it is only counted. */
  const fail = async (submission: unknown) => {
    touch();
    const id = await play.current;
    if (id) await run.fail(id, submission);
  };
  useEffect(() => {
    if (timeUp) void fail(null);
  }, [timeUp]);
  const clock = useRef(0);
  clock.current = seconds;

  const openHelp = () => help && setHelpOpen(true);
  const closeHelp = () => {
    setHelpOpen(false);
    setStarted(true);
  };
  const heart =
    run.heart &&
    (() => void run.heart?.().catch(() => toast(t("common.failed"))));

  /** With `maxHints`: the hint to show for free, or 0. A lost one may be paid. */
  const owed = () =>
    unshown.current || (lost.current <= hintsTaken ? lost.current : 0);
  /** The number of the last hint; the next one is paid as the one after it. */
  const lastHint = () =>
    run.maxHints === undefined
      ? hintsUsed.current
      : Math.max(hintsTaken, hintsUsed.current, owed());
  /** Undefined: no limit. One that is paid but not shown is still there. */
  const hintsLeft =
    run.maxHints === undefined
      ? undefined
      : Math.max(0, run.maxHints - lastHint()) + (owed() ? 1 : 0);
  const hintTip =
    hintsLeft === undefined
      ? undefined
      : t(hintsLeft ? "hint.left" : "hint.none", { n: String(hintsLeft) });

  /**
   * The n-th hint of a level is paid for once; on a fresh board it is free,
   * unless the run has `maxHints`.
   */
  const askHint = () => {
    const now = Date.now();
    const again = now - lastAsk.current < AGAIN_MS;
    lastAsk.current = now;
    if (payingNow.current) return;
    // Said here too: a phone has no tooltip.
    if (hintsLeft === 0) return toast(t("hint.none"));
    const paid =
      run.maxHints === undefined ? hintsUsed.current < hintsTaken : owed() > 0;
    if (hintIdle) setHintKey((k) => k + 1);
    else if (run.hint === "free" || paid) showHint();
    else if (quickHint && again) return;
    else if (quickHint && balance >= HINT_PRICE) void payHint();
    else setHintOpen(true);
  };
  const showHint = () => {
    hintsUsed.current = owed() || hintsUsed.current + 1;
    unshown.current = 0;
    lost.current = 0;
    if (run.maxHints !== undefined) dropHint();
    setHintKey((k) => k + 1);
  };
  const takeHint = async () => {
    // A second click while the sheet closes pays nothing more.
    if (run.hint === "free" || owed()) return true;
    const n = lastHint() + 1;
    if (run.maxHints !== undefined && n > run.maxHints) {
      // Another tab took the last one while the sheet was open.
      setHintOpen(false);
      toast(t("hint.none"));
      return false;
    }
    if (run.maxHints !== undefined) keepHint(level.id, n);
    const result = await run.hint(n);
    if (!result.ok) toast(t("common.failed"));
    if (run.maxHints !== undefined) {
      if (result.ok) unshown.current = n;
      else if (result.reason === "network") lost.current = n;
      else dropHint();
    }
    return result.ok;
  };
  /** Without the sheet. What the board no longer takes is free the next time. */
  const payHint = async () => {
    const board = hintBoard.current;
    payingNow.current = true;
    setPaying(true);
    const ok = await takeHint();
    payingNow.current = false;
    setPaying(false);
    if (ok && hintBoard.current === board) showHint();
  };

  const moreTime = async () => {
    const id = await play.current;
    const result = id ? await run.extendTime?.(id) : undefined;
    if (result?.ok) {
      // From now when the time is up: a tab that slept is far past its limit.
      const base = level.timeLimit ?? 0;
      setExtra(
        (s) => Math.max(clock.current, base + s) + TIME_BONUS_MS / 1000 - base,
      );
    } else toast(t("common.failed"));
  };
  const left = limit === undefined ? undefined : limit - seconds;
  const canExtend = !!run.extendTime && playing && balance >= TIME_PRICE;

  const onSubmit = useCallback(
    (submission: unknown): VerifyResult => {
      const result = verify(submission);
      if (result.ok) {
        touch(); // the first move can be the solve
        setSolved(submission);
        setDone(true);
        save(submission);
      } else void fail(submission);
      return result;
    },
    [verify, run],
  );
  // The link's level stays as it was clicked: giving up can change the pick.
  const chosen = useRef<string>(undefined);
  const easierId = chosen.current ?? easier;
  const giveUp = () => {
    chosen.current = easierId;
    run.gaveUp?.();
  };
  /** The card is up already; the stars fill in once the solve is saved. */
  const save = async (submission: unknown) => {
    const ms = clock.current * 1000;
    const mine = play.current;
    const id = await mine;
    const result = id
      ? await run.solve(id, submission, ms, guideMs.current)
      : ({ ok: false, reason: "unknown-play" } as const);
    // Played again meanwhile: these stars are not the new play's.
    if (play.current === mine) setEarned(result.ok ? result.earned : null);
    if (!result.ok) toast(t(`unsaved.${result.reason}`));
  };
  const resetBoard = () => {
    setResetKey(resetKey + 1);
    setCanUndo(false);
    if (run.maxHints === undefined) hintsUsed.current = 0;
  };
  /** Asks first, unless there is no move to lose. */
  const askReset = () => (canUndo ? setResetOpen(true) : resetBoard());
  const playAgain = () => {
    setRunKey(runKey + 1);
    setDone(false);
    setPast(undefined);
    setEarned(undefined);
    setExtra(0);
    resetBoard();
  };
  const toggleSolution = () => {
    if (showing) {
      setRevealed(null);
      playAgain(); // a fresh board and clock
      return;
    }
    const found = solution?.() ?? null;
    if (found === null) toast(t("level.noSolution"));
    setRevealed(found);
  };
  const paused =
    !started ||
    timeUp ||
    helpOpen ||
    hintOpen ||
    resetOpen ||
    feedbackOpen ||
    systemSharing ||
    sharing !== null;
  // Stable between clock ticks, so the view does not re-render every second.
  const api = useMemo<BoardApi>(
    () => ({
      locale,
      mode: done || showing ? "review" : "play",
      submission: done ? solved : revealed,
      revealed: showing,
      onSubmit,
      resetKey,
      undoKey,
      onCanUndo,
      hintKey,
      onHintIdle: setHintIdle,
      onRestart: () => {
        hintsUsed.current = 0;
      },
      paused,
    }),
    [
      locale,
      done,
      solved,
      showing,
      revealed,
      onSubmit,
      resetKey,
      undoKey,
      onCanUndo,
      hintKey,
      paused,
    ],
  );
  const frozen = timeUp || done || showing;
  // For a payment's late answer: another board, or none that takes a hint.
  hintBoard.current = frozen || hintIdle ? null : resetKey;
  // With a `page` the level is unknown, and its type is not told either.
  const name = run.page ? undefined : (typeName?.[locale] ?? level.type);
  const title = name === undefined ? run.label : `${name} ${run.label}`;

  const shareLevel = async () => {
    const difficulty = run.difficulty ? t(`difficulty.${run.difficulty}`) : "";
    const noHints = run.card.hints && (past ? !past.hinted : hintsTaken === 0);
    const time = past ? past.ms : seconds * 1000;
    const data = {
      text: done
        ? [
            "Brainful",
            title,
            ...(difficulty ? [difficulty] : []),
            ...(time === null ? [] : [formatClock(time / 1000)]),
            ...(noHints ? [t("share.noHints")] : []),
          ].join(" · ")
        : t(difficulty ? "share.challenge" : "share.challengePlain", {
            level: title,
            difficulty,
          }),
      url: `${location.origin}${run.page ?? `/play/${level.id}`}`,
    };
    setSystemSharing(true);
    const result = await systemShare(data);
    setSystemSharing(false);
    if (result === "shared") void run.share?.();
    if (result === "none") setSharing(data);
  };
  const share = run.share && shareLevel;
  const Feedback = run.feedback;
  const typeHref = run.page ? undefined : `/type/${level.type}`;

  return (
    <section
      class="shell"
      style={accent ? `--type-accent:${accent}` : undefined}
    >
      <ShellTopBar
        typeName={name}
        art={art}
        typeHref={typeHref}
        no={level.no}
        label={run.label}
        by={run.by}
        back={run.back}
        backLabel={run.backLabel}
        difficulty={run.difficulty}
        is3d={is3d}
        timer={
          past ? (
            past.ms !== null && <Timer seconds={past.ms / 1000} />
          ) : (
            <Timer
              seconds={seconds}
              limit={limit}
              hidden={hideTimer && limit === undefined && !done}
            />
          )
        }
        hearted={hearted}
        onHeart={heart}
        onHelp={openHelp}
        onShare={share}
        tool={tool}
        onFeedback={Feedback && (() => setFeedbackOpen(true))}
        feedbackLabel={feedbackLabel}
      />
      <TabTitle text={title} />
      {/* Levels have no names: the heading is "<Type> #n" (or a draft's title), for screen readers */}
      <h1 class="sr-only">{title}</h1>
      {level.prompt && <p class="shell__prompt">{level.prompt[locale]}</p>}
      <div class="shell__stage">
        <div
          ref={boardRef}
          class="shell__board"
          data-board-theme={theme ?? undefined}
          data-hidden={timeUp ? "" : undefined}
          inert={timeUp}
          aria-hidden={timeUp ? "true" : undefined}
        >
          {children?.(api)}
        </div>
        {timeUp && (
          <div class="shell__overlay">
            <TimeUpCard
              onPlayAgain={playAgain}
              onMoreTime={canExtend ? moreTime : undefined}
            />
          </div>
        )}
      </div>
      {/* Below the board, so the board never moves at the solve moment */}
      {done && <ReviewBadge />}
      {past && (
        <SolvedView
          solve={past}
          card={run.card}
          next={next}
          typeHref={typeHref}
          onPlayAgain={playAgain}
          onShare={share}
        />
      )}
      {done && !past && (
        <Celebrate
          seconds={seconds}
          difficulty={run.difficulty}
          earned={earned}
          card={run.card}
          next={next}
          typeHref={typeHref}
          onPlayAgain={playAgain}
          onShare={share}
        />
      )}
      {done && !past && afterSolve?.(first.current)}
      {/* Always there where time is sold, so nothing moves when it fills */}
      {run.extendTime && left !== undefined && !done && (
        <div class="shell__extend">
          {canExtend && !timeUp && left <= TIME_BONUS_MS / 1000 && (
            <MoreTime onClick={moreTime} />
          )}
        </div>
      )}
      {solution && !done && (
        <Button
          variant="secondary"
          size="sm"
          class="shell__solution"
          onClick={toggleSolution}
        >
          {t(showing ? "level.hideSolution" : "level.showSolution")}
        </Button>
      )}
      <div class="shell__actions">
        {/* Nothing left to do on a solved board */}
        {!done && (
          <>
            <Button
              variant="secondary"
              icon="undo"
              disabled={frozen || !canUndo}
              onClick={undo}
            >
              {t("common.undo")}
            </Button>
            <Button
              variant="secondary"
              icon="reset"
              disabled={frozen}
              onClick={askReset}
            >
              {t("common.reset")}
            </Button>
            <Button
              variant="secondary"
              icon="bulb"
              disabled={frozen || !boardHint || paying}
              aria-disabled={hintsLeft === 0 || undefined}
              aria-label={hintTip && `${t("common.hint")}. ${hintTip}`}
              data-tip={hintTip}
              onClick={askHint}
            >
              {t("common.hint")}
              {hintsLeft !== undefined && ` (${hintsLeft})`}
            </Button>
          </>
        )}
        {/* The top bar's tools, shown here only in the phone toolbar */}
        <span class="shell__more">
          {heart && (
            <Button
              variant="ghost"
              icon="heart"
              class={hearted ? "is-hearted" : undefined}
              aria-pressed={hearted}
              onClick={heart}
            >
              {t("level.favorite")}
            </Button>
          )}
          {share && (
            <Button variant="ghost" icon="share" onClick={share}>
              {t("level.share")}
            </Button>
          )}
          <Button
            variant="ghost"
            icon="help"
            class="shell__help"
            onClick={openHelp}
          >
            {t("level.helpShort")}
          </Button>
        </span>
      </div>
      {/* The last on the page and always there: nothing moves when it fills */}
      {run.gaveUp && !done && (
        <p class="shell__easier">
          {easierId !== undefined && !showing && (
            <a href={`/play/${easierId}`} onClick={giveUp}>
              {t("level.easier")}
            </a>
          )}
        </p>
      )}
      {helpOpen && help && (
        <HelpDialog
          guide={help.guide}
          typeName={typeName?.en ?? level.type}
          level={
            counted && !run.page
              ? { id: level.id, label: run.label }
              : undefined
          }
          data={level.data}
          complex={help.complex}
          onClose={closeHelp}
        />
      )}
      {hintOpen && !frozen && (
        <HintSheet
          balance={balance}
          noHintGone={hintsTaken > 0 || solvedBefore}
          left={hintTip}
          onTake={takeHint}
          onClose={(show) => {
            setHintOpen(false);
            if (show) showHint();
          }}
        />
      )}
      {resetOpen && !frozen && (
        <ResetDialog
          onClose={(reset) => {
            setResetOpen(false);
            if (reset) resetBoard();
          }}
        />
      )}
      {feedbackOpen && Feedback && (
        <Feedback onClose={() => setFeedbackOpen(false)} />
      )}
      {sharing && (
        <ShareSheet
          data={sharing}
          onShared={() => void run.share?.()}
          onClose={() => setSharing(null)}
        />
      )}
    </section>
  );
}
