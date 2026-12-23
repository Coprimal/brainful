import type { ClientType } from "../registry.ts";
import { ShiftArt, shiftMedal } from "./Art.tsx";

// The shift type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const shift: ClientType = {
  name: { en: "Shifting Rows", vi: "Dịch hàng" },
  accent: "var(--accent-shift)",
  icon: "shift",
  art: ShiftArt,
  medal: shiftMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
