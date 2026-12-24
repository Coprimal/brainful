import type { ClientType } from "../registry.ts";
import { SequenceArt, sequenceMedal } from "./Art.tsx";

// The sequence type's eager entry (registry.ts): its name, art tile and lazy
// loaders.
export const sequence: ClientType = {
  name: { en: "Next Number", vi: "Số tiếp theo" },
  accent: "var(--accent-sequence)",
  icon: "sequence",
  art: SequenceArt,
  medal: sequenceMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
