import type { ClientType } from "../registry.ts";
import { MagnetArt, magnetMedal } from "./Art.tsx";

// The magnet type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const magnet: ClientType = {
  name: { en: "Magnet", vi: "Nam châm" },
  accent: "var(--accent-magnet)",
  icon: "magnet",
  art: MagnetArt,
  medal: magnetMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
