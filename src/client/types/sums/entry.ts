import type { ClientType } from "../registry.ts";
import { SumsArt, sumsMedal } from "./Art.tsx";

// The sums type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const sums: ClientType = {
  name: { en: "Sum Hunt", vi: "Săn tổng" },
  accent: "var(--accent-sums)",
  icon: "sums",
  art: SumsArt,
  medal: sumsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
