import type { ClientType } from "../registry.ts";
import { HanoiArt, hanoiMedal } from "./Art.tsx";

// The hanoi type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const hanoi: ClientType = {
  name: { en: "Tower of Hanoi", vi: "Tháp Hà Nội" },
  accent: "var(--accent-hanoi)",
  icon: "hanoi",
  art: HanoiArt,
  medal: hanoiMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
