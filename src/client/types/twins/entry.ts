import type { ClientType } from "../registry.ts";
import { TwinsArt, twinsMedal } from "./Art.tsx";

// The twins type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const twins: ClientType = {
  name: { en: "Twins", vi: "Song sinh" },
  accent: "var(--accent-twins)",
  icon: "twins",
  art: TwinsArt,
  medal: twinsMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
