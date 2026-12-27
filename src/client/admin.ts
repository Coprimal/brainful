import { useEffect, useState } from "preact/hooks";
import type { Theme } from "../core/economy/rules.ts";
import { useGame } from "./store/game.ts";

// Admin mode in the browser. The worker alone decides (an HttpOnly cookie);
// this flag only says it is worth asking, so other visitors never send a
// request for it.
const FLAG = "brainful.admin";

/** The local site is always in admin mode; a build drops that check. */
const worthAsking = () => import.meta.env.DEV || flagged();

/** Undefined: this browser is worth asking about, and has no answer yet. */
let admin: boolean | undefined = worthAsking() ? undefined : false;
let asked = false;
/** The local site: always in admin mode, so there is no way out of it. */
let local = false;
export const isLocalAdmin = () => local;
/** Surely not in admin mode: false too while the worker is being asked. */
export const isNoAdmin = () => admin === false;
const listeners = new Set<(admin: boolean) => void>();

function setAdmin(on: boolean): void {
  admin = on;
  try {
    if (on) localStorage.setItem(FLAG, "1");
    else localStorage.removeItem(FLAG);
  } catch {
    // Storage blocked: admin mode lasts for this page only.
  }
  for (const listener of listeners) listener(on);
  if (!on) previewTheme(null);
}

function flagged(): boolean {
  try {
    return localStorage.getItem(FLAG) !== null;
  } catch {
    return false;
  }
}

/** Asks the worker: is admin mode set up, and is this browser in it. */
export async function adminStatus(): Promise<{
  on: boolean;
  admin: boolean;
  local?: boolean;
}> {
  const res = await fetch("/api/admin");
  if (!res.ok) throw new Error(`/api/admin: ${res.status}`);
  const status = await res.json();
  local = status.local === true; // first: setAdmin renders
  setAdmin(status.admin);
  return status;
}

export type LoginResult = "ok" | "wrong" | "too-many" | "failed";

export async function adminLogin(password: string): Promise<LoginResult> {
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) setAdmin(true);
    if (res.ok) return "ok";
    if (res.status === 401) return "wrong";
    return res.status === 429 ? "too-many" : "failed";
  } catch {
    return "failed";
  }
}

/** False when the worker could not be reached (still signed in). */
export async function adminLogout(): Promise<boolean> {
  try {
    const res = await fetch("/api/admin/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (res.ok) setAdmin(false);
    return res.ok;
  } catch {
    return false;
  }
}

/** Whether this browser is in admin mode; false until the worker says so. */
export const useAdmin = (): boolean => useAdminAnswer() ?? false;

/** The same, but undefined while the worker is being asked. */
export function useAdminAnswer(): boolean | undefined {
  const [on, setOn] = useState(admin);
  useEffect(() => {
    listeners.add(setOn);
    setOn(admin);
    if (!asked && worthAsking()) {
      asked = true;
      adminStatus().catch(() => {
        asked = false; // the next page asks again
        admin ??= false;
        for (const listener of listeners) listener(admin);
      });
    }
    return () => {
      listeners.delete(setOn);
    };
  }, []);
  return on;
}

// A board theme the admin only looks at: in this tab's memory, never saved.
// It ends when the player's own theme (`over`) changes, as in the shop.
type Preview = { theme: Theme; over: Theme | null } | null;
let preview: Preview = null;
const previewListeners = new Set<(preview: Preview) => void>();

/** Admin mode only: shows a theme that is not owned; null ends it. */
export function previewTheme(next: Preview): void {
  preview = next;
  for (const listener of previewListeners) listener(next);
}

/** The theme the boards show now: the admin's preview, else the player's. */
export function useBoardTheme(): Theme | null {
  const { theme } = useGame();
  const [previewed, setPreviewed] = useState(preview);
  useEffect(() => {
    previewListeners.add(setPreviewed);
    setPreviewed(preview);
    return () => {
      previewListeners.delete(setPreviewed);
    };
  }, []);
  return previewed?.over === theme ? previewed.theme : theme;
}
