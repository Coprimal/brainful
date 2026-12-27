import type { ClientType } from "../registry.ts";
import { GatesArt, gatesMedal } from "./Art.tsx";

// The gates type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const gates: ClientType = {
  name: { en: "Timed Gates", vi: "Cổng hẹn giờ" },
  accent: "var(--accent-gates)",
  icon: "gates",
  art: GatesArt,
  medal: gatesMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
