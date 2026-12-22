import type { ClientType } from "../registry.ts";
import { LinkArt, linkMedal } from "./Art.tsx";

// The link type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const link: ClientType = {
  name: { en: "Color Pairs", vi: "Nối màu" },
  accent: "var(--accent-link)",
  icon: "link",
  art: LinkArt,
  medal: linkMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
