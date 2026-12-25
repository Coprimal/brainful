import { version } from "../../../package.json";
import type { Level } from "../../core/level.ts";
import { levelCode } from "./code.ts";

const NEW_ISSUE = "https://github.com/Coprimal/brainful/issues/new";

/**
 * A new GitHub issue about a level, filled in but not sent. No `labels`: GitHub
 * answers 404 to those from anyone who may not label the repository's issues.
 */
export function problemUrl(
  level: Pick<Level, "id" | "no" | "difficulty">,
  typeName: string,
  origin: string,
): string {
  const name = `${typeName} ${levelCode(level)}`;
  const body = `**What is wrong?**



**What did you expect?**



---
- Level: [${name}](${origin}/play/${level.id}) (\`${level.id}\`)
- Difficulty: ${level.difficulty}
- Version: ${version}
`;
  return `${NEW_ISSUE}?${new URLSearchParams({ title: `[${name}] `, body })}`;
}

/** The same for the guide of a type, "How to play", read on `level` if any. */
export function guideUrl(
  typeName: string,
  origin: string,
  level?: { id: string; label: string },
): string {
  const name = level ? `${typeName} ${level.label}` : typeName;
  // The label only in the title: a player's own title is no Markdown of ours.
  const body = `**Reason** (what is unclear?)



**Suggestion** (how could it be better?)



---
- Game: ${typeName}
${level ? `- Level: ${origin}/play/${level.id}\n` : ""}- Version: ${version}
`;
  const title = `[${name}] How to play: `;
  return `${NEW_ISSUE}?${new URLSearchParams({ title, body })}`;
}
