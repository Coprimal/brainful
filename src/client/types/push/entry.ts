import type { ClientType } from "../registry.ts";
import { PushArt, pushMedal } from "./Art.tsx";

// The push type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const push: ClientType = {
  name: { en: "Crates", vi: "Đẩy thùng" },
  accent: "var(--accent-push)",
  icon: "push",
  art: PushArt,
  medal: pushMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
