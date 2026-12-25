import { useId } from "preact/hooks";
import { useT } from "../i18n";
import { Icon } from "../ui/Icon";
import { usePopover } from "./usePopover";

// Feedback on the guide itself: a button in the footer of "How to play" that
// opens one choice above it, a new GitHub issue already filled in.

export function GuideFeedback({ href }: { href: string }) {
  const t = useT();
  const { open, toggle, button, pop } = usePopover();
  const id = useId();

  return (
    <div class="help-feedback">
      <button
        ref={button}
        type="button"
        class="btn btn--sm btn--secondary"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        <Icon name="flag" size={16} />
        {t("feedback.title")}
      </button>
      {open && (
        <div ref={pop} id={id} class="help-pop">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={toggle}
          >
            <span>{t("help.unclear")}</span>
            <span class="help-feedback__note">{t("help.unclearText")}</span>
          </a>
        </div>
      )}
    </div>
  );
}
