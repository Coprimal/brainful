import type { ClientType } from "../registry.ts";
import { GemsArt, gemsMedal } from "./Art.tsx";

// The gems type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const gems: ClientType = {
  name: { en: "Gems", vi: "Ngọc" },
  accent: "var(--accent-gems)",
  icon: "gems",
  art: GemsArt,
  medal: gemsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
