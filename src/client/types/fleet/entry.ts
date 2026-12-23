import type { ClientType } from "../registry.ts";
import { FleetArt, fleetMedal } from "./Art.tsx";

// The fleet type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const fleet: ClientType = {
  name: { en: "Fleet", vi: "Hạm đội" },
  accent: "var(--accent-fleet)",
  icon: "fleet",
  art: FleetArt,
  medal: fleetMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
