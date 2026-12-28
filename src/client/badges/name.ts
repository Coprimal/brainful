import type { Badge } from "../../core/economy/badges.ts";
import type { Translate } from "../i18n";
import { clientType } from "../types/registry";

/** "Trail: 10 solved", "Daily trio ×7". */
export function badgeName(badge: Badge, t: Translate): string {
  const { name, goal, times } = badge;
  const type = badge.type ? clientType(badge.type) : undefined;
  const of = type ? `${t(type.name)}: ` : "";
  return `${of}${t(name, { n: goal })}${times ? ` ×${goal}` : ""}`;
}
