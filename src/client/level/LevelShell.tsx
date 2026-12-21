import type { ComponentChildren } from "preact";
import { useCallback, useMemo, useState } from "preact/hooks";
import type { Level, LocaleText } from "../../core/level.ts";
import type { VerifyResult } from "../../core/types/common.ts";
import { HelpDialog } from "../help/HelpDialog";
import { type Locale, useLocale, useT } from "../i18n";
import type { ClientType, ViewProps } from "../types/registry";
import { Button } from "../ui/Button";
import { DifficultyChip, NumberChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import { Celebrate } from "./Celebrate";
import { levelCode } from "./code.ts";
import { HintsSheet } from "./Hints";
import { markSolved } from "./solved.ts";
import { Timer, useClock } from "./Timer";
import "./shell.css";
import "./strings";

type TopBarProps = {
  typeName: string;
  difficulty: Level["difficulty"];
  /** The level's number within its type, shown as a "#n" chip. */
  no?: number;
  /** The timer node (a <Timer /> in the shell). */
  timer: ComponentChildren;
  onHeart(): void;
  onHelp(): void;
  onShare(): void;
};

export function ShellTopBar(props: TopBarProps) {
  const t = useT();
  return (
    <header class="shell__bar">
      <div class="shell__bar-row">
        <a
          class="shell__back btn btn--icon btn--md btn--ghost"
          href="/"
          aria-label={t("common.back")}
        >
          <Icon name="back" size={20} />
        </a>
        <span class="shell__type">{props.typeName}</span>
        {props.no !== undefined && <NumberChip no={props.no} />}
        <DifficultyChip difficulty={props.difficulty} />
        <span class="shell__spacer" />
        {props.timer}
        {/* On a phone these move to the bottom toolbar (.shell__more) */}
        <span class="shell__bar-tools">
          <Button
            variant="icon"
            icon="heart"
            label={t("level.favorite")}
            onClick={props.onHeart}
          />
          <Button
            variant="icon"
            icon="share"
            label={t("level.share")}
            onClick={props.onShare}
          />
          <Button
            variant="icon"
            icon="help"
            label={t("level.help")}
            onClick={props.onHelp}
          />
        </span>
      </div>
    </header>
  );
}

export function TimeUpCard({ onPlayAgain }: { onPlayAgain(): void }) {
  const t = useT();
  return (
    <section class="card timeup anim-pop" role="alert">
      <h2 class="card__title">{t("level.timeUp")}</h2>
      <p>{t("level.timeUpText")}</p>
      <Button onClick={onPlayAgain}>{t("level.playAgain")}</Button>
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
> & { locale: Locale };

type ShellProps = {
  level: Level;
  /** The type's display name; the raw `type` shows when there is no entry. */
  typeName?: LocaleText;
  accent?: string;
  /** Hint draws on the board (bumps `hintKey`); else the text hints sheet. */
  boardHint?: boolean;
  /** The type's guide; "?" opens it, `auto` opens it on the first play. */
  help?: {
    type: string;
    guide: ClientType["guide"];
    complex?: boolean;
    auto: boolean;
  };
  verify(submission: unknown): VerifyResult;
  /** The next level's ID in play order (the celebrate card links to it). */
  next?: string;
  /** Admin mode only: a submission that solves the level, or null. */
  solution?: () => unknown;
  /** The board slot; empty until a type has a client entry. */
  children?: (api: BoardApi) => ComponentChildren;
};

export function LevelShell({
  level,
  typeName,
  accent,
  boardHint,
  help,
  verify,
  next,
  solution,
  children,
}: ShellProps) {
  const t = useT();
  const locale = useLocale();
  const [resetKey, setResetKey] = useState(0);
  const [runKey, setRunKey] = useState(0); // restarts the clock
  const [undoKey, setUndoKey] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  // Counts every Hint press; never goes back, so a reset never fires a hint.
  const [hintKey, setHintKey] = useState(0);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintsShown, setHintsShown] = useState(1);
  const [solved, setSolved] = useState<unknown>(undefined);
  const [done, setDone] = useState(false);
  // Admin's solution on the board (null: hidden). Never counts as a solve.
  const [revealed, setRevealed] = useState<unknown>(null);
  const showing = revealed !== null;
  const [helpOpen, setHelpOpen] = useState(!!help?.auto);
  // The clock starts only after an auto-opened guide is closed.
  const [started, setStarted] = useState(!help?.auto);

  const limit = level.timeLimit;
  // A count-up clock waits while the guide is open; a countdown never does.
  // The clock halts by itself at the limit, until "Play again".
  const seconds = useClock(
    done || showing || !started || (helpOpen && limit === undefined),
    runKey,
    limit,
  );
  const timeUp = !done && !showing && limit !== undefined && seconds >= limit;

  const soon = () => toast(t("level.soon"));
  const openHelp = help ? () => setHelpOpen(true) : soon;
  const closeHelp = () => {
    setHelpOpen(false);
    setStarted(true);
  };
  const hints = level.hints ?? [];

  const onSubmit = useCallback(
    (submission: unknown): VerifyResult => {
      const result = verify(submission);
      if (result.ok) {
        markSolved(level.id);
        setSolved(submission);
        setDone(true);
      }
      return result;
    },
    [verify, level.id],
  );
  const playAgain = () => {
    setRunKey(runKey + 1);
    setResetKey(resetKey + 1);
    setCanUndo(false);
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
      onCanUndo: setCanUndo,
      hintKey,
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
      hintKey,
    ],
  );
  const frozen = timeUp || done || showing;
  const name = typeName ? typeName[locale] : level.type;

  return (
    <section
      class="shell"
      style={accent ? `--type-accent:${accent}` : undefined}
    >
      <ShellTopBar
        typeName={name}
        no={level.no}
        difficulty={level.difficulty}
        timer={<Timer seconds={seconds} limit={limit} />}
        onHeart={soon}
        onHelp={openHelp}
        onShare={soon}
      />
      {/* Levels have no names: the heading is "<Type> #n", for screen readers */}
      <h1 class="sr-only">{`${name} ${levelCode(level)}`}</h1>
      {level.prompt && <p class="shell__prompt">{level.prompt[locale]}</p>}
      <div class="shell__stage">
        <div
          class="shell__board"
          data-hidden={timeUp ? "" : undefined}
          inert={timeUp}
          aria-hidden={timeUp ? "true" : undefined}
        >
          {children?.(api)}
        </div>
        {timeUp && (
          <div class="shell__overlay">
            <TimeUpCard onPlayAgain={playAgain} />
          </div>
        )}
      </div>
      {/* Below the board, so the board never moves at the solve moment */}
      {done && <ReviewBadge />}
      {done && (
        <Celebrate
          seconds={seconds}
          difficulty={level.difficulty}
          next={next}
        />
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
        <Button
          variant="secondary"
          icon="undo"
          disabled={frozen || !canUndo}
          onClick={() => setUndoKey(undoKey + 1)}
        >
          {t("common.undo")}
        </Button>
        <Button
          variant="secondary"
          icon="reset"
          disabled={frozen}
          onClick={() => {
            setResetKey(resetKey + 1);
            setCanUndo(false);
          }}
        >
          {t("common.reset")}
        </Button>
        <Button
          variant="secondary"
          icon="bulb"
          disabled={frozen || (!boardHint && hints.length === 0)}
          onClick={() =>
            boardHint ? setHintKey(hintKey + 1) : setHintsOpen(true)
          }
        >
          {t("common.hint")}
        </Button>
        {/* The top bar's tools, shown here only in the phone toolbar */}
        <span class="shell__more">
          <Button variant="ghost" icon="heart" onClick={soon}>
            {t("level.favorite")}
          </Button>
          <Button variant="ghost" icon="share" onClick={soon}>
            {t("level.share")}
          </Button>
          <Button variant="ghost" icon="help" onClick={openHelp}>
            {t("level.helpShort")}
          </Button>
        </span>
      </div>
      {helpOpen && help && (
        <HelpDialog
          type={help.type}
          guide={help.guide}
          complex={help.complex}
          clockRuns={limit !== undefined && started && !done}
          onClose={closeHelp}
        />
      )}
      {hintsOpen && (
        <HintsSheet
          hints={hints}
          locale={locale}
          shown={hintsShown}
          onNext={() => setHintsShown(Math.min(hintsShown + 1, hints.length))}
          onClose={() => setHintsOpen(false)}
        />
      )}
    </section>
  );
}
