import { useEffect, useRef, useState } from "preact/hooks";
import { Modes } from "../create/Modes";
import { plain, useLanguage, useT } from "../i18n";
import { SITES, systemShare } from "../level/Share";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import { pictureOf, RATIOS, type Ratio } from "./picture.ts";
import type { Result } from "./state.ts";
import "./iq.css";
import "./strings";

const NAMES = Object.keys(RATIOS) as Ratio[];

/** Whether this browser has a share sheet that takes a picture. */
const sharesFiles = () =>
  !!navigator.canShare?.({
    files: [new File([""], "a.png", { type: "image/png" })],
  });

type Picture = { ratio: Ratio; blob: Blob; url: string };

const fileOf = ({ blob, ratio }: Picture, score: number) =>
  new File([blob], `brainful-${score}-${ratio.replace(":", "x")}.png`, {
    type: blob.type,
  });

/** The result as a picture and one line with the link, to post anywhere. */
export function ShareResult({
  result,
  onClose,
}: {
  result: Result;
  onClose(): void;
}) {
  const t = useT();
  const language = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const [canShare] = useState(sharesFiles);
  const [ratio, setRatio] = useState<Ratio>("1:1");
  /** Goes up to draw it again after a failure. */
  const [run, setRun] = useState(0);
  const [picture, setPicture] = useState<Picture | "failed" | null>(null);
  const { score, size, done } = result;
  const link = `${location.origin}/iq`;
  const words = t("iq.shareText", { n: String(score) });
  const text = plain(words);

  // Drawn ahead: a share must start in the click itself.
  useEffect(() => {
    let url = "";
    let live = true;
    setPicture(null);
    pictureOf(ratio, {
      score,
      outcomes: Array.from({ length: size }, (_, i) => done[i]?.outcome ?? 0),
      of: t("iq.shareOf"),
      solved: t("iq.solvedOf", {
        n: String(done.filter((d) => d.outcome > 0).length),
        size: String(size),
      }),
      note: t("iq.shareNote"),
      link: location.host,
    }).then(
      (blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPicture({ ratio, blob, url });
      },
      () => live && setPicture("failed"),
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ratio, language, result, run]);

  // Not the one of the ratio before, which is still there for a frame.
  const ready =
    picture && picture !== "failed" && picture.ratio === ratio ? picture : null;
  const files = ready ? [fileOf(ready, score)] : [];

  const share = async () => {
    // The link in the text: many apps drop a url that comes with a file.
    const shared = await systemShare({ text: `${text}\n${link}`, files });
    if (shared === "none") toast(t("common.failed"));
  };
  const copy = async (items: () => Promise<void>) => {
    try {
      await items();
      toast(t("share.copied"));
    } catch {
      toast(t("share.copyFailed"));
    }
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
        class="dialog iq-share"
        role="dialog"
        aria-modal="true"
        aria-labelledby="iq-share-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="iq-share-title" class="dialog__title">
            {t("iq.share")}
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
          <Modes<Ratio>
            label={t("iq.shareRatio")}
            modes={NAMES.map((id) => ({
              id,
              name: (
                <span class="iq-share__ratio">
                  <span
                    class="iq-share__shape"
                    style={{ aspectRatio: RATIOS[id].join("/") }}
                  />
                  {id}
                </span>
              ),
            }))}
            value={ratio}
            disabled={false}
            onChange={setRatio}
          />
          <div class="iq-share__stage">
            <div
              class="iq-share__picture"
              style={{
                aspectRatio: RATIOS[ratio].join("/"),
                "--ratio": RATIOS[ratio][0] / RATIOS[ratio][1],
              }}
              aria-busy={!ready && picture !== "failed"}
            >
              {ready ? (
                <img src={ready.url} alt={`${score}% ${t("iq.shareOf")}`} />
              ) : picture === "failed" ? (
                <div class="iq-share__failed" role="alert">
                  <p>{t("common.failed")}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setRun(run + 1)}
                  >
                    {t("iq.again")}
                  </Button>
                </div>
              ) : (
                <span class="wait">
                  <span class="spinner" />
                </span>
              )}
            </div>
          </div>
          <div class="iq-share__do">
            {canShare && (
              <Button icon="share" disabled={!ready} onClick={share}>
                {t("level.share")}
              </Button>
            )}
            <a
              class={`btn btn--${canShare ? "secondary" : "primary"} btn--md`}
              href={ready?.url}
              download={files[0]?.name}
              aria-disabled={!ready}
            >
              {t("iq.shareSave")}
            </a>
            <Button
              variant="secondary"
              disabled={!ready}
              onClick={() =>
                copy(async () => {
                  if (!ready) return;
                  await navigator.clipboard.write([
                    new ClipboardItem({ [ready.blob.type]: ready.blob }),
                  ]);
                })
              }
            >
              {t("iq.shareCopyImage")}
            </Button>
          </div>
          <div class="iq-share__text">
            <p dir="auto">
              {words}
              <br />
              <span class="iq-share__link">{link}</span>
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                copy(() => navigator.clipboard.writeText(`${text}\n${link}`))
              }
            >
              {t("iq.shareCopyText")}
            </Button>
          </div>
          <p class="iq-share__hint">{t("iq.shareSites")}</p>
          <div class="iq-share__sites">
            {SITES.map((site) => (
              <a
                key={site.name}
                class="btn btn--secondary btn--sm"
                href={site.href({ text, url: link })}
                target="_blank"
                rel="noopener noreferrer"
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
