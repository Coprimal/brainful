import type { ClientType } from "../registry.ts";
import { PatchArt, patchMedal } from "./Art.tsx";

// The patch type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const patch: ClientType = {
  name: { en: "Shapes", vi: "Ghép hình" },
  accent: "var(--accent-patch)",
  icon: "patch",
  art: PatchArt,
  medal: patchMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
