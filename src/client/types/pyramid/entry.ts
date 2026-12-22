import type { ClientType } from "../registry.ts";
import { PyramidArt, pyramidMedal } from "./Art.tsx";

// The pyramid type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const pyramid: ClientType = {
  name: { en: "Number Pyramid", vi: "Tháp số" },
  accent: "var(--accent-pyramid)",
  icon: "pyramid",
  art: PyramidArt,
  medal: pyramidMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
