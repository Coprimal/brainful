import type { ClientType } from "../registry.ts";
import { TrailArt, trailMedal } from "./Art.tsx";

// The trail type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const trail: ClientType = {
  name: { en: "Trail", vi: "Lối đi" },
  accent: "var(--accent-trail)",
  icon: "trail",
  art: TrailArt,
  medal: trailMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  editor: () => import("./Editor.tsx"),
  boardHint: true,
};
