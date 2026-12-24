import type { ClientType } from "../registry.ts";
import { WheelArt, wheelMedal } from "./Art.tsx";

// The wheel type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const wheel: ClientType = {
  name: { en: "Turntable", vi: "Bàn xoay" },
  accent: "var(--accent-wheel)",
  icon: "wheel",
  art: WheelArt,
  medal: wheelMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
