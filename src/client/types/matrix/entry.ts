import type { ClientType } from "../registry.ts";
import { MatrixArt, matrixMedal } from "./Art.tsx";

// The matrix type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const matrix: ClientType = {
  name: { en: "Missing Picture", vi: "Hình còn thiếu" },
  accent: "var(--accent-matrix)",
  icon: "matrix",
  art: MatrixArt,
  medal: matrixMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
