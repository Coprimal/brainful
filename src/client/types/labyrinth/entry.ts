import type { ClientType } from "../registry.ts";
import { LabyrinthArt, labyrinthMedal } from "./Art.tsx";

// The labyrinth type's eager entry (registry.ts): its name, art tile and lazy
// loaders.
export const labyrinth: ClientType = {
  name: { en: "Classic Maze", vi: "Mê cung cổ điển" },
  accent: "var(--accent-labyrinth)",
  icon: "labyrinth",
  art: LabyrinthArt,
  medal: labyrinthMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
