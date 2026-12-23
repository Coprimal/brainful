import type { ClientType } from "../registry.ts";
import { MazeArt, mazeMedal } from "./Art.tsx";

// The maze type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const maze: ClientType = {
  name: { en: "Maze", vi: "Mê cung" },
  accent: "var(--accent-maze)",
  icon: "maze",
  art: MazeArt,
  medal: mazeMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  editor: () => import("./Editor.tsx"),
  boardHint: true,
};
