import type { ClientType } from "../registry.ts";
import { WaterArt, waterMedal } from "./Art.tsx";

// The water type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const water: ClientType = {
  name: { en: "Water Level", vi: "Mực nước" },
  accent: "var(--accent-water)",
  icon: "water",
  art: WaterArt,
  medal: waterMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
