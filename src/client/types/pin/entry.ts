import type { ClientType } from "../registry.ts";
import { PinArt, pinMedal } from "./Art.tsx";

// The pin type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const pin: ClientType = {
  name: { en: "Pull the Pin", vi: "Rút chốt" },
  accent: "var(--accent-pin)",
  icon: "pin",
  art: PinArt,
  medal: pinMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
