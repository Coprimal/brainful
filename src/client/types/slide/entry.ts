import type { ClientType } from "../registry.ts";
import { SlideArt, slideMedal } from "./Art.tsx";

// The slide type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const slide: ClientType = {
  name: { en: "Sliding Tiles", vi: "Trượt số" },
  accent: "var(--accent-slide)",
  icon: "slide",
  art: SlideArt,
  medal: slideMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
