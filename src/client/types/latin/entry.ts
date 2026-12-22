import type { ClientType } from "../registry.ts";
import { LatinArt, latinMedal } from "./Art.tsx";

// The latin type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const latin: ClientType = {
  name: { en: "More or Less", vi: "Lớn bé" },
  accent: "var(--accent-latin)",
  icon: "latin",
  art: LatinArt,
  medal: latinMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
