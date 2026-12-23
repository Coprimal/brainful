import type { ClientType } from "../registry.ts";
import { SightArt, sightMedal } from "./Art.tsx";

// The sight type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const sight: ClientType = {
  name: { en: "Lines of Sight", vi: "Góc nhìn" },
  accent: "var(--accent-sight)",
  icon: "sight",
  art: SightArt,
  medal: sightMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
