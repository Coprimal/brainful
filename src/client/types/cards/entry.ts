import type { ClientType } from "../registry.ts";
import { CardsArt, cardsMedal } from "./Art.tsx";

// The cards type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const cards: ClientType = {
  name: { en: "Four Cards", vi: "Bốn lá bài" },
  accent: "var(--accent-cards)",
  icon: "cards",
  art: CardsArt,
  medal: cardsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
