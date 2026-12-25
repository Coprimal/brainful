import type { ClientType } from "../registry.ts";
import { ChessArt, chessMedal } from "./Art.tsx";

// The chess type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const chess: ClientType = {
  name: { en: "Checkmate", vi: "Chiếu bí" },
  accent: "var(--accent-chess)",
  icon: "chess",
  art: ChessArt,
  medal: chessMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
