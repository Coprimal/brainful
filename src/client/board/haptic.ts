/**
 * A light tick when a touch drag enters a new cell. Feature-detected; never
 * for a mouse or pen, and never when the player asked for less motion.
 */
export function tick(pointerType: string): void {
  if (pointerType !== "touch" || typeof navigator.vibrate !== "function")
    return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate(6);
}
