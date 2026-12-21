import type { ClientType } from "../registry.ts";
import { NonogramArt } from "./Art.tsx";

// The nonogram type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const nonogram: ClientType = {
  name: { en: "Pixel", vi: "Pixel" },
  accent: "var(--accent-nonogram)",
  icon: "nonogram",
  art: NonogramArt,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
