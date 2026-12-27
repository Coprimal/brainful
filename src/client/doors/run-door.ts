import { DOOR_HINTS } from "../../core/doors.ts";
import { translate } from "../i18n";
import type { Run } from "../level/run.ts";
import { officialRun } from "../level/run-official.ts";
import { game } from "../store/game.ts";
import { type OpenDoor, savingDoor } from "./data.ts";
import "./strings.ts";

/**
 * A door, played in the player's game under its own id. Nothing here names the
 * level behind it or how hard that is.
 */
export function doorRun({
  no,
  total,
  level,
}: Pick<OpenDoor, "no" | "total" | "level">): Run {
  return {
    ...officialRun(level, { feedback: undefined }),
    // Read at each render: the language can change meanwhile.
    get label() {
      return translate("doors.no", { n: String(no) });
    },
    difficulty: null,
    back: "/doors",
    page: `/doors/${no}`,
    card: {
      stars: true,
      hints: true,
      note: "doors.noStars",
      action:
        no < total
          ? { label: "doors.next", href: `/doors/${no + 1}` }
          : { label: "doors.all", href: "/doors" },
    },
    solve: (...args) => savingDoor(game.solve(...args)),
    maxHints: DOOR_HINTS,
    heart: undefined,
    // The order of the doors is fixed: no skill picks what comes next.
    tried: undefined,
    gaveUp: undefined,
  };
}
