import type { ClientType } from "../registry.ts";
import { PegsArt, pegsMedal } from "./Art.tsx";

// The pegs type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const pegs: ClientType = {
  name: { en: "Last Peg", vi: "Viên cuối cùng" },
  accent: "var(--accent-pegs)",
  icon: "pegs",
  art: PegsArt,
  medal: pegsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
