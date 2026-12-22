import type { ClientType } from "../registry.ts";
import { ScalesArt, scalesMedal } from "./Art.tsx";

// The scales type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const scales: ClientType = {
  name: { en: "Weights", vi: "Quả cân" },
  accent: "var(--accent-scales)",
  icon: "scales",
  art: ScalesArt,
  medal: scalesMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
