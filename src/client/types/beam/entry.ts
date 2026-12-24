import type { ClientType } from "../registry.ts";
import { BeamArt, beamMedal } from "./Art.tsx";

// The beam type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const beam: ClientType = {
  name: { en: "Light Beam", vi: "Tia sáng" },
  accent: "var(--accent-beam)",
  icon: "beam",
  art: BeamArt,
  medal: beamMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
