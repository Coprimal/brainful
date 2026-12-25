import type { ClientType } from "../registry.ts";
import { TetraArt, tetraMedal } from "./Art.tsx";

// The tetra type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const tetra: ClientType = {
  name: { en: "Color Pyramid", vi: "Kim tự tháp màu" },
  accent: "var(--accent-tetra)",
  icon: "tetra",
  art: TetraArt,
  medal: tetraMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
