import type { ClientType } from "../registry.ts";
import { SliceArt, sliceMedal } from "./Art.tsx";

// The slice type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const slice: ClientType = {
  name: { en: "Slices", vi: "Lát cắt" },
  accent: "var(--accent-slice)",
  icon: "slice",
  art: SliceArt,
  medal: sliceMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
