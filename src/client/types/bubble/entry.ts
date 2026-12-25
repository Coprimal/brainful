import type { ClientType } from "../registry.ts";
import { BubbleArt, bubbleMedal } from "./Art.tsx";

// The bubble type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const bubble: ClientType = {
  name: { en: "Bubbles", vi: "Bong bóng" },
  accent: "var(--accent-bubble)",
  icon: "bubble",
  art: BubbleArt,
  medal: bubbleMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
