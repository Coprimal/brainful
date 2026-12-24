import { lessMotion, prefs } from "../store/prefs.ts";

/**
 * A light tick when a touch drag enters a new cell. Feature-detected; never
 * for a mouse or pen, and never when the player asked for less motion or for no
 * vibration.
 */
export function tick(pointerType: string): void {
  if (pointerType !== "touch" || typeof navigator.vibrate !== "function")
    return;
  if (prefs().noVibration || lessMotion()) return;
  navigator.vibrate(6);
}
