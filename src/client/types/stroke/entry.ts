import type { ClientType } from "../registry.ts";
import { StrokeArt, strokeMedal } from "./Art.tsx";

// The stroke type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const stroke: ClientType = {
  name: { en: "One Stroke", vi: "Một nét" },
  accent: "var(--accent-stroke)",
  icon: "stroke",
  art: StrokeArt,
  medal: strokeMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
