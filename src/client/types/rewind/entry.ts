import type { ClientType } from "../registry.ts";
import { RewindArt, rewindMedal } from "./Art.tsx";

// The rewind type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const rewind: ClientType = {
  name: { en: "Rewind", vi: "Tua ngược" },
  accent: "var(--accent-rewind)",
  icon: "rewind",
  art: RewindArt,
  medal: rewindMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
