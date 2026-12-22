import type { ClientType } from "../registry.ts";
import { AnswerArt, answerMedal } from "./Art.tsx";

// The "answer" type's eager entry (registry.ts): its name, art tile and lazy loaders.
export const answer: ClientType = {
  name: { en: "Mystery Number", vi: "Số bí ẩn" },
  accent: "var(--accent-answer)",
  icon: "answer",
  art: AnswerArt,
  medal: answerMedal,
  view: () => import("./View.tsx"),
  guide: () => import("./Guide.tsx"),
  boardHint: true,
};
