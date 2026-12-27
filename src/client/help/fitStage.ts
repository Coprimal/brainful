/** A demo's stage is about as high as this at most (px). */
const MAX_H = 160;
/** But never smaller than this share, so that its words can still be read. */
const LEAST = 0.65;
const LEAST_WORD = 0.8;
const LEAST_SENTENCE = 0.85;

function leastOf(stage: HTMLElement): number {
  let least = LEAST;
  for (const el of stage.querySelectorAll(":not(style)")) {
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const words = node.textContent?.match(/\p{L}{2,}/gu)?.length ?? 0;
      if (words > 2) return LEAST_SENTENCE;
      if (words > 0) least = LEAST_WORD;
    }
  }
  return least;
}

/**
 * Makes the stage of a demo smaller when it is too high, all of it alike: the
 * demo must not push the rules off the screen. A ref, or called once it is
 * drawn.
 */
export function fitStage(stage: HTMLElement | null) {
  if (!stage) return;
  stage.style.zoom = "";
  const share = MAX_H / stage.clientHeight;
  if (share >= 1) return;
  stage.style.zoom = String(Math.max(leastOf(stage), share));
}
