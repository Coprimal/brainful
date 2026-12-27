import type { ClientType } from "../registry.ts";
import { AcornArt, acornMedal } from "./Art.tsx";

// The acorn type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const acorn: ClientType = {
  name: { en: "Acorn Drop", vi: "Thả hạt dẻ" },
  accent: "var(--accent-acorn)",
  icon: "acorn",
  art: AcornArt,
  medal: acornMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
