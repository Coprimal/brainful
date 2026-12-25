import type { ClientType } from "../registry.ts";
import { LiftArt, liftMedal } from "./Art.tsx";

// The lift type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const lift: ClientType = {
  name: { en: "Lifts", vi: "Bệ nâng" },
  accent: "var(--accent-lift)",
  icon: "lift",
  art: LiftArt,
  medal: liftMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
