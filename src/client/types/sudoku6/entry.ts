import type { ClientType } from "../registry.ts";
import { Sudoku6Art, sudoku6Medal } from "./Art.tsx";

// The sudoku6 type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const sudoku6: ClientType = {
  name: { en: "Sudoku 6", vi: "Sudoku 6" },
  accent: "var(--accent-sudoku6)",
  icon: "sudoku",
  art: Sudoku6Art,
  medal: sudoku6Medal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
