import type { ClientType } from "../registry.ts";
import { SwapArt, swapMedal } from "./Art.tsx";

// The swap type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const swap: ClientType = {
  name: { en: "Trading Places", vi: "Đổi chỗ" },
  accent: "var(--accent-swap)",
  icon: "swap",
  art: SwapArt,
  medal: swapMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
