import type { ClientType } from "../registry.ts";
import { RecallArt, recallMedal } from "./Art.tsx";

// The recall type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const recall: ClientType = {
  name: { en: "Flashback", vi: "Nhớ thứ tự" },
  accent: "var(--accent-recall)",
  icon: "recall",
  art: RecallArt,
  medal: recallMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
