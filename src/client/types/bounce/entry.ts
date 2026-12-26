import type { ClientType } from "../registry.ts";
import { BounceArt, bounceMedal } from "./Art.tsx";

// The bounce type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const bounce: ClientType = {
  name: { en: "Bounce", vi: "Bóng nảy" },
  accent: "var(--accent-bounce)",
  icon: "bounce",
  art: BounceArt,
  medal: bounceMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
