import type { ClientType } from "../registry.ts";
import { SinkArt, sinkMedal } from "./Art.tsx";

// The sink type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const sink: ClientType = {
  name: { en: "Soft Ground", vi: "Đất lún" },
  accent: "var(--accent-sink)",
  icon: "sink",
  art: SinkArt,
  medal: sinkMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
  is3d: true,
};
