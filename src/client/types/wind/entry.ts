import type { ClientType } from "../registry.ts";
import { WindArt, windMedal } from "./Art.tsx";

// The wind type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const wind: ClientType = {
  name: { en: "Glide", vi: "Lượn gió" },
  accent: "var(--accent-wind)",
  icon: "wind",
  art: WindArt,
  medal: windMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
