import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lostIn } from "../../scripts/generators/room-kit.ts";
import type { RoomGame } from "../../src/core/room.ts";
import * as bubble from "../../src/core/types/bubble-sim.ts";
import * as combo from "../../src/core/types/combo-sim.ts";
import * as eras from "../../src/core/types/eras-sim.ts";
import * as lift from "../../src/core/types/lift-sim.ts";
import * as magnet from "../../src/core/types/magnet-sim.ts";
import * as rewind from "../../src/core/types/rewind-sim.ts";
import * as water from "../../src/core/types/water-sim.ts";

/** The data of a hand-made level. */
const dataOf = (type: string, id: string): unknown => {
  const url = new URL(`../../levels/${type}/${id}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")).data;
};

/** `lostIn` for the room that a type makes of the data of a level. */
const lostOf = <Hall, State>(
  hall: Hall | null,
  gameOf: (hall: Hall) => RoomGame<State>,
  budget?: number,
) => {
  if (!hall) throw new Error("not a level");
  return lostIn(gameOf(hall), budget);
};

describe("lostIn", () => {
  it("counts the positions from which a room can't be won any more", () => {
    const lost = (id: string, budget?: number) =>
      lostOf(bubble.parseLoft(dataOf("bubble", id)), bubble.gameOf, budget);
    expect(lost("bb-e01")).toEqual({ positions: 32, lost: 0 });
    expect(lost("bb-m01")).toEqual({ positions: 555, lost: 171 });
    expect(lost("bb-h01")).toEqual({ positions: 3992, lost: 933 });
    expect(lost("bb-h01", 1000)).toBeNull();
  });

  it("finds no dead end in the hand-made easy rooms", () => {
    const found = [
      lostOf(rewind.parseYard(dataOf("rewind", "rw-e01")), rewind.gameOf),
      lostOf(water.parsePool(dataOf("water", "wt-e01")), water.gameOf),
      lostOf(eras.parsePlace(dataOf("eras", "er-e01")), eras.gameOf),
      lostOf(lift.parseHall(dataOf("lift", "lf-e01")), lift.gameOf),
      lostOf(magnet.parseHall(dataOf("magnet", "mg-e01")), magnet.gameOf),
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
        lostOf(
          combo.hallOf(dataOf("combo", `cr-e0${n}`) as combo.ComboData),
          combo.gameOf,
        ),
      ),
    ];
    expect(found.map((counts) => counts?.lost)).toEqual(Array(13).fill(0));
  });
});
