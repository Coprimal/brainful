import type { ClientType } from "../registry.ts";
import { FacesArt, facesMedal } from "./Art.tsx";

// The faces type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const faces: ClientType = {
  name: { en: "Color Cube", vi: "Khối sáu màu" },
  accent: "var(--accent-faces)",
  icon: "faces",
  art: FacesArt,
  medal: facesMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
