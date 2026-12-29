/** What a tap acts on: there it shows no tip. */
const CONTROL = "a, button, label, input, [role=button]";
const OPEN_MS = 2000;

/**
 * A finger cannot hover: its tap shows an element's `data-tip` for a moment; a
 * second one, or one elsewhere, takes it away. Its look is in ui.css.
 */
export function startTips() {
  let open: Element | null = null;
  let timer: number | undefined;
  const close = () => {
    clearTimeout(timer);
    open?.removeAttribute("data-tip-open");
    open = null;
  };
  // Not `click`: iOS may send none for what is no control. After a scroll the
  // browser sends `pointercancel` instead. Capture phase: whoever stops it.
  const onUp = (e: PointerEvent) => {
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    const at = e.target as Element;
    const tip = at.closest(CONTROL) ? null : at.closest("[data-tip]");
    const isSecond = tip === open;
    close();
    if (!tip || isSecond) return;
    tip.setAttribute("data-tip-open", "");
    open = tip;
    timer = window.setTimeout(close, OPEN_MS);
  };
  document.addEventListener("pointerup", onUp, true);
}
