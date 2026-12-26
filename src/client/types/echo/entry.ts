import type { ClientType } from "../registry.ts";
import { EchoArt, echoMedal } from "./Art.tsx";

// The echo type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const echo: ClientType = {
  name: { en: "Past Self", vi: "Bản sao của bạn" },
  accent: "var(--accent-echo)",
  icon: "echo",
  art: EchoArt,
  medal: echoMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
