import type { ClientType } from "../registry.ts";
import { ShadowArt, shadowMedal } from "./Art.tsx";

// The shadow type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const shadow: ClientType = {
  name: { en: "Shadows", vi: "Xếp bóng" },
  accent: "var(--accent-shadow)",
  icon: "shadow",
  art: ShadowArt,
  medal: shadowMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
