import type { ClientType } from "../registry.ts";
import { MirrorArt, mirrorMedal } from "./Art.tsx";

// The mirror type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const mirror: ClientType = {
  name: { en: "Symmetry", vi: "Đối xứng" },
  accent: "var(--accent-mirror)",
  icon: "mirror",
  art: MirrorArt,
  medal: mirrorMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
