import type { ClientType } from "../registry.ts";
import { GemsArt } from "./Art.tsx";

// The gems type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const gems: ClientType = {
  name: { en: "Gems", vi: "Ngọc" },
  accent: "var(--accent-gems)",
  icon: "gems",
  art: GemsArt,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
