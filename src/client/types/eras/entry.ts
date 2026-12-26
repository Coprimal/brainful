import type { ClientType } from "../registry.ts";
import { ErasArt, erasMedal } from "./Art.tsx";

// The eras type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const eras: ClientType = {
  name: { en: "Then and Now", vi: "Xưa và nay" },
  accent: "var(--accent-eras)",
  icon: "eras",
  art: ErasArt,
  medal: erasMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
