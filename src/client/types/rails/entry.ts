import type { ClientType } from "../registry.ts";
import { RailsArt, railsMedal } from "./Art.tsx";

// The rails type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const rails: ClientType = {
  name: { en: "On Rails", vi: "Trên ray" },
  accent: "var(--accent-rails)",
  icon: "rails",
  art: RailsArt,
  medal: railsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
