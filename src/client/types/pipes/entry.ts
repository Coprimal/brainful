import type { ClientType } from "../registry.ts";
import { PipesArt, pipesMedal } from "./Art.tsx";

// The pipes type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const pipes: ClientType = {
  name: { en: "Pipes", vi: "Đường ống" },
  accent: "var(--accent-pipes)",
  icon: "pipes",
  art: PipesArt,
  medal: pipesMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
