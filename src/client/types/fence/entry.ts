import type { ClientType } from "../registry.ts";
import { FenceArt, fenceMedal } from "./Art.tsx";

// The fence type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const fence: ClientType = {
  name: { en: "Loop", vi: "Vòng kín" },
  accent: "var(--accent-fence)",
  icon: "fence",
  art: FenceArt,
  medal: fenceMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
