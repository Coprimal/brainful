import type { ClientType } from "../registry.ts";
import { RiverArt, riverMedal } from "./Art.tsx";

// The river type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const river: ClientType = {
  name: { en: "River Crossing", vi: "Qua sông" },
  accent: "var(--accent-river)",
  icon: "river",
  art: RiverArt,
  medal: riverMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
