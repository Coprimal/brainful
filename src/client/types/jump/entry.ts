import type { ClientType } from "../registry.ts";
import { JumpArt, jumpMedal } from "./Art.tsx";

// The jump type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const jump: ClientType = {
  name: { en: "Leaps", vi: "Bước nhảy" },
  accent: "var(--accent-jump)",
  icon: "jump",
  art: JumpArt,
  medal: jumpMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
