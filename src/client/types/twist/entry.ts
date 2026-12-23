import type { ClientType } from "../registry.ts";
import { TwistArt, twistMedal } from "./Art.tsx";

// The twist type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const twist: ClientType = {
  name: { en: "Turning Blocks", vi: "Xoay khối" },
  accent: "var(--accent-twist)",
  icon: "twist",
  art: TwistArt,
  medal: twistMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
