import type { ClientType } from "../registry.ts";
import { RollArt, rollMedal } from "./Art.tsx";

// The roll type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const roll: ClientType = {
  name: { en: "Rolling Die", vi: "Lăn xúc xắc" },
  accent: "var(--accent-roll)",
  icon: "roll",
  art: RollArt,
  medal: rollMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
