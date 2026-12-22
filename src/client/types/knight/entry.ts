import type { ClientType } from "../registry.ts";
import { KnightArt, knightMedal } from "./Art.tsx";

// The knight type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const knight: ClientType = {
  name: { en: "Knight's Tour", vi: "Mã đi tuần" },
  accent: "var(--accent-knight)",
  icon: "knight",
  art: KnightArt,
  medal: knightMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
