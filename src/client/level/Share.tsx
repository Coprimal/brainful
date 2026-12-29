import { useRef } from "preact/hooks";
import { plain, useT } from "../i18n";
import { useModal } from "../modal";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import "./shell.css"; // .share__…; /create shows this without the shell
import "./strings";

export type ShareData = { text: string; url: string };

/**
 * The system's share sheet. "none": this browser has none (show ShareSheet);
 * "closed": the player closed it without sharing.
 */
export async function systemShare(
  data: Partial<ShareData> & { files?: File[] },
): Promise<"shared" | "closed" | "none"> {
  if (!navigator.share) return "none";
  try {
    await navigator.share({ ...data, text: data.text && plain(data.text) });
    return "shared";
  } catch (e) {
    // InvalidStateError: a share is open already (a second tap).
    return e instanceof DOMException &&
      (e.name === "AbortError" || e.name === "InvalidStateError")
      ? "closed"
      : "none";
  }
}

// WhatsApp and Telegram get spaces as %20: they may show a "+" as it is.
export const SITES: { name: string; href(data: ShareData): string }[] = [
  {
    name: "WhatsApp",
    href: ({ text, url }) =>
      `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
  },
  {
    name: "Telegram",
    href: ({ text, url }) =>
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
  },
  {
    name: "X",
    href: ({ text, url }) =>
      `https://x.com/intent/post?${new URLSearchParams({ text, url })}`,
  },
  {
    name: "Facebook",
    href: ({ url }) =>
      `https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({ u: url })}`,
  },
  {
    name: "LinkedIn",
    href: ({ url }) =>
      `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url })}`,
  },
];

/** Where there is no system share sheet: copy the text, or post it on a site. */
export function ShareSheet({
  data: shared,
  onShared,
  onClose,
}: {
  data: ShareData;
  onShared(): void;
  onClose(): void;
}) {
  const t = useT();
  const data = { ...shared, text: plain(shared.text) };
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${data.text}\n${data.url}`);
    } catch {
      toast(t("share.copyFailed"));
      return;
    }
    toast(t("share.copied"));
    onShared();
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
        aria-labelledby="share-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="share-title" class="dialog__title">
            {t("level.share")}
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
          <p class="share__text" dir="auto">
            {shared.text}
            <br />
            {data.url}
          </p>
          <div class="share__sites">
            <button
              type="button"
              class="btn btn--primary btn--md"
              onClick={copy}
            >
              {t("share.copy")}
            </button>
            {SITES.map((site) => (
              <a
                key={site.name}
                class="btn btn--secondary btn--md"
                href={site.href(data)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onShared}
              >
                {site.name}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
