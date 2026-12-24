import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { useT } from "../i18n";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "./strings";

/** Two presses closer than this are one: a double click. */
const AGAIN_MS = 500;
/** How long Skip waits for its second press. */
const SURE_MS = 4000;

/** A held Enter presses again and again, also what got the focus meanwhile. */
const noRepeat = (e: KeyboardEvent) => {
  if (e.repeat) e.preventDefault();
};

type FirmProps = {
  secondary?: boolean;
  busy?: boolean;
  describedBy?: string;
  onClick(): void;
  children: ComponentChildren;
};

/**
 * For a step that cannot be taken back. It may appear where another button
 * was, so the rest of a double click there does not press it.
 */
export function FirmButton(props: FirmProps) {
  const { secondary, busy, describedBy, onClick, children } = props;
  const since = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    since.current = performance.now();
  }, []);
  return (
    <Button
      variant={secondary ? "secondary" : "primary"}
      aria-busy={busy}
      aria-describedby={describedBy}
      onKeyDown={noRepeat}
      onClick={(e: MouseEvent) => {
        // `detail` is 0 for a key: that is never the rest of a click.
        const isRest =
          e.detail > 0 && performance.now() - since.current < AGAIN_MS;
        if (!isRest && !busy) onClick();
      }}
    >
      {children}
    </Button>
  );
}

/** Asks for a second press, until some time or anything else is done. */
export function SkipButton({
  disabled,
  sure,
  onSure,
  onSkip,
}: {
  disabled: boolean;
  /** The next press skips. */
  sure: boolean;
  onSure(sure: boolean): void;
  onSkip(): void;
}) {
  const t = useT();
  const asked = useRef(0);
  useEffect(() => {
    if (!sure) return;
    const cancel = () => onSure(false);
    const onOther = (e: Event) => {
      const isHere =
        e.target instanceof Element && e.target.closest(".iq__skip");
      const isPress =
        !(e instanceof KeyboardEvent) || e.key === "Enter" || e.key === " ";
      if (!isHere || !isPress) cancel();
    };
    const timer = setTimeout(cancel, SURE_MS);
    addEventListener("pointerdown", onOther, true);
    addEventListener("keydown", onOther, true);
    return () => {
      clearTimeout(timer);
      removeEventListener("pointerdown", onOther, true);
      removeEventListener("keydown", onOther, true);
    };
  }, [sure]);
  const press = () => {
    const now = performance.now();
    if (!sure) {
      asked.current = now;
      onSure(true);
    } else if (now - asked.current >= AGAIN_MS) onSkip();
  };
  return (
    <Button
      variant="secondary"
      class="iq__skip"
      disabled={disabled}
      onKeyDown={noRepeat}
      onClick={press}
    >
      {/* Both keep their room: the button stays where it is */}
      <span class="iq__either">
        <span data-off={sure ? "" : undefined}>
          <Icon name="step" size={16} />
          {t("iq.skip")}
        </span>
        <span data-off={sure ? undefined : ""}>
          <Icon name="step" size={16} />
          {t("iq.skipSure")}
        </span>
      </span>
    </Button>
  );
}
