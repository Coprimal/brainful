import type { ClientType } from "../registry.ts";
import { ClimbArt, climbMedal } from "./Art.tsx";

// The climb type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const climb: ClientType = {
  name: { en: "Step Up", vi: "Leo bậc" },
  accent: "var(--accent-climb)",
  icon: "climb",
  art: ClimbArt,
  medal: climbMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
