import type { ClientType } from "../registry.ts";
import { GearsArt, gearsMedal } from "./Art.tsx";

// The gears type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const gears: ClientType = {
  name: { en: "Gears", vi: "Bánh răng" },
  accent: "var(--accent-gears)",
  icon: "gears",
  art: GearsArt,
  medal: gearsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
