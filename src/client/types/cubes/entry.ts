import type { ClientType } from "../registry.ts";
import { CubesArt, cubesMedal } from "./Art.tsx";

// The cubes type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const cubes: ClientType = {
  name: { en: "Count the Cubes", vi: "Đếm khối" },
  accent: "var(--accent-cubes)",
  icon: "cubes",
  art: CubesArt,
  medal: cubesMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
