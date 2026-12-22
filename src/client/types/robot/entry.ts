import type { ClientType } from "../registry.ts";
import { RobotArt, robotMedal } from "./Art.tsx";

// The "robot" type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const robot: ClientType = {
  name: { en: "Robot", vi: "Robot" },
  accent: "var(--accent-robot)",
  icon: "robot",
  art: RobotArt,
  medal: robotMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
