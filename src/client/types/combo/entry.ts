import type { ClientType } from "../registry.ts";
import { ComboArt, comboMedal } from "./Art.tsx";

// The combo type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const combo: ClientType = {
  name: { en: "Challenge Rooms", vi: "Phòng thử thách" },
  accent: "var(--accent-combo)",
  icon: "combo",
  art: ComboArt,
  medal: comboMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
