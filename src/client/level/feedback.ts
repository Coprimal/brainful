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

/**
 * The same for the guide of a type, "How to play", read on `level` if any. It
 * opens the form .github/ISSUE_TEMPLATE/how-to-play.yml by its field ids: a
 * form's own labels are set for everyone.
 */
export function guideUrl(
  typeName: string,
  origin: string,
  level?: { id: string; label: string },
): string {
  const name = level ? `${typeName} ${level.label}` : typeName;
  return `${NEW_ISSUE}?${new URLSearchParams({
    template: "how-to-play.yml",
    title: `[${name}] How to play: `,
    game: typeName,
    ...(level && { level: `${origin}/play/${level.id}` }),
    version,
  })}`;
}

/**
 * An idea for a new puzzle type. The outline of the text is in the form,
 * .github/ISSUE_TEMPLATE/new-type.yml.
 */
export function newTypeUrl(): string {
  return `${NEW_ISSUE}?${new URLSearchParams({
    template: "new-type.yml",
    title: "[New puzzle type] ",
    version,
  })}`;
}
