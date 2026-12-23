import type { ClientType } from "../registry.ts";
import { MinesArt, minesMedal } from "./Art.tsx";

// The mines type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const mines: ClientType = {
  name: { en: "Minesweeper", vi: "Dò mìn" },
  accent: "var(--accent-mines)",
  icon: "mines",
  art: MinesArt,
  medal: minesMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
