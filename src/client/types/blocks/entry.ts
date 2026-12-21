import type { ClientType } from "../registry.ts";
import { BlocksArt, blocksMedal } from "./Art.tsx";

// The blocks type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const blocks: ClientType = {
  name: { en: "Blocks", vi: "Khối" },
  accent: "var(--accent-blocks)",
  icon: "blocks",
  art: BlocksArt,
  medal: blocksMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
