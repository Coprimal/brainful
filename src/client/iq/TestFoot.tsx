import type { RefObject } from "preact";
import { openSignIn } from "../account/SignIn";
import { useT } from "../i18n";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { FirmButton, SkipButton } from "./buttons";
import type { Phase } from "./usePuzzle.ts";
import "./iq.css";
import "./strings";

type Props = {
  footRef: RefObject<HTMLDivElement | null>;
  phase: Phase;
  /** An answer did not get through and is sent again. */
  resending: boolean;
  renewed: boolean;
  canUndo: boolean;
  /** The next press on Skip skips. */
  sure: boolean;
  onSure(sure: boolean): void;
  onUndo(): void;
  onReset(): void;
  onSkip(): void;
  onHandIn(): void;
  onChange(): void;
  onNext(): void;
};

/**
 * One line that says how it stands, and what the player can do now. Both keep
 * their room, so the board above never moves.
 */
export function TestFoot(props: Props) {
  const { phase, sure } = props;
  const t = useT();
  const asks = phase.is === "round" && phase.asks;
  return (
    <div ref={props.footRef} class="iq__foot">
      <div class="iq__say" role="status">
        <Says {...props} />
      </div>
      {phase.is === "closed" ? (
        <div class="iq__go">
          <FirmButton key="next" onClick={props.onNext}>
            {t(phase.over ? "iq.toResult" : "help.next")}
          </FirmButton>
        </div>
      ) : asks ? (
        <div class="iq__go">
          <FirmButton key="change" secondary onClick={props.onChange}>
            {t("iq.change")}
          </FirmButton>
          <FirmButton key="hand-in" onClick={props.onHandIn}>
            {t("iq.handIn")}
          </FirmButton>
        </div>
      ) : phase.is === "stuck" ? (
        <div class="iq__go">
          <FirmButton
            key="stuck"
            onClick={phase.signedOut ? openSignIn : phase.again}
          >
            {t(phase.signedOut ? "signIn.button" : "iq.again")}
          </FirmButton>
        </div>
      ) : (
        <div class="shell__actions">
          <Button
            variant="secondary"
            icon="undo"
            disabled={phase.is !== "play" || !props.canUndo}
            onClick={props.onUndo}
          >
            {t("common.undo")}
          </Button>
          <Button
            variant="secondary"
            icon="reset"
            disabled={phase.is !== "play"}
            onClick={props.onReset}
          >
            {t("common.reset")}
          </Button>
          <SkipButton
            disabled={phase.is !== "play"}
            sure={sure}
            onSure={props.onSure}
            onSkip={props.onSkip}
          />
        </div>
      )}
    </div>
  );
}

function Says({ phase, resending, renewed, sure }: Props) {
  const t = useT();
  const line = (key: string, soon = true) => (
    // A new node for each message: it fades in, one that may be over at once
    // only after a moment.
    <p key={key} class={soon ? "iq__line" : "iq__line iq__line--late"}>
      {phase.is === "closed" && phase.outcome > 0 && (
        <Icon name="check" size={16} class="iq__check" />
      )}
      <span>{t(key)}</span>
    </p>
  );
  switch (phase.is) {
    case "closed":
      return line(phase.says);
    case "stuck":
      return line(phase.signedOut ? "iq.signedOut" : "common.failed");
    case "sending":
      return resending ? line("iq.resending") : line("iq.checking", false);
    case "waiting":
      if (resending) return line("iq.resending");
      return phase.up ? line("level.timeUp") : line("iq.checking", false);
    case "round":
      return phase.asks ? line("iq.once") : null;
    case "play":
      if (sure) {
        return (
          <p key="sure" class="iq__line">
            {/* On the button too, but its new name is not read out */}
            <span class="sr-only">{`${t("iq.skipSure")}. `}</span>
            <span>{t("iq.skipNote")}</span>
          </p>
        );
      }
      return renewed ? line("iq.renewed") : null;
  }
}
