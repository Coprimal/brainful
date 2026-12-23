import type { ClientType } from "../registry.ts";
import { FlagsArt, flagsMedal } from "./Art.tsx";

// The flags type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const flags: ClientType = {
  name: { en: "Flags", vi: "Quốc kỳ" },
  accent: "var(--accent-flags)",
  icon: "flags",
  art: FlagsArt,
  medal: flagsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
