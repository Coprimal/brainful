import type { ClientType } from "../registry.ts";
import { BalanceArt } from "./Art.tsx";

// The balance type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const balance: ClientType = {
  name: { en: "Balance", vi: "Cân bằng" },
  accent: "var(--accent-balance)",
  icon: "balance",
  art: BalanceArt,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
