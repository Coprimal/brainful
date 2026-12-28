import { useT } from "../i18n";

/**
 * The level page before its chunks load: the shell's shape (bar, prompt,
 * board, actions) softly shimmering; the spinner fades in after
 * ~150 ms. Eager, with its CSS in pages.css, so both loading steps (the page
 * chunk, then the level) show the same shape. `iq`: for an IQ test, which
 * keeps the site's bar on a phone (pages.css).
 */
export function LevelSkeleton({ iq }: { iq?: boolean }) {
  const t = useT();
  return (
    <section class="skel-level" data-iq={iq || undefined} aria-busy="true">
      <div class="skel-level__bar">
        <div class="skel-level__row">
          <span class="skel skel--icon" />
          <span class="skel skel--art" />
          <span class="skel-level__title">
            <span class="skel skel--word" />
            <span class="skel skel--chip" />
          </span>
          <span class="skel-level__spacer" />
          <span class="skel skel--word" />
        </div>
      </div>
      <span class="skel skel--line" />
      <div class="skel-level__stage">
        <span class="skel skel--board" />
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      </div>
      <div class="skel-level__actions">
        <span class="skel skel--button" />
        <span class="skel skel--button" />
        <span class="skel skel--button" />
      </div>
    </section>
  );
}
