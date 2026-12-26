import type { ClientType } from "../registry.ts";
import { InkArt, inkMedal } from "./Art.tsx";

// The ink type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const ink: ClientType = {
  name: { en: "Days Ago", vi: "Mấy ngày trước" },
  accent: "var(--accent-ink)",
  icon: "ink",
  art: InkArt,
  medal: inkMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
