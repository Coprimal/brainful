import type { ClientType } from "../registry.ts";

// The trail type's eager entry (registry.ts): its name and lazy loaders.
export const trail: ClientType = {
  name: { en: "Trail", vi: "Lối đi" },
  accent: "var(--accent-trail)",
  icon: "trail",
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
};
