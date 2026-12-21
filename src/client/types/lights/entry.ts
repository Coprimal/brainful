import type { ClientType } from "../registry.ts";
import { LightsArt, lightsMedal } from "./Art.tsx";

// The lights type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const lights: ClientType = {
  name: { en: "Lanterns", vi: "Đèn lồng" },
  accent: "var(--accent-lights)",
  icon: "lights",
  art: LightsArt,
  medal: lightsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
