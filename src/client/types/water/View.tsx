import { useMemo } from "preact/hooks";
import type { Dir } from "../../../core/iso.ts";
import {
  gameOf,
  heightOf,
  isDry,
  MAX_WATER,
  type Pool,
  parsePool,
  type State,
  TURN,
  valveOf,
} from "../../../core/types/water-sim.ts";
import { Gauge } from "../../board/parts/gauge";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { facingOf, turnsOf } from "./logic.ts";
import { cellOf, itemsOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "water.board":
      "Water Level board. Arrow keys or W, A, S, D walk or swim one step; T, Enter or Space turns the valve you stand on; Backspace takes it back.",
    "water.walk": "Walked. {at}",
    "water.swim": "Swimming. {at}",
    "water.gem": "Took a gem, {n} left. {at}",
    "water.turn": "Turned the valve: the water stands at {n}. {at}",
    "water.at": "Row {row}, column {col}, height {z}.",
    "water.on": "Valve {n}.",
  },
  vi: {
    "water.board":
      "Bàn Mực nước. Phím mũi tên hoặc W, A, S, D để đi hay bơi từng bước; T, Enter hoặc phím cách để xoay van dưới chân; Backspace để lùi lại.",
    "water.walk": "Đã đi. {at}",
    "water.swim": "Đang bơi. {at}",
    "water.gem": "Đã lấy ngọc, còn {n}. {at}",
    "water.turn": "Đã xoay van: nước ở mức {n}. {at}",
    "water.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "water.on": "Van số {n}.",
  },
});

export default function WaterView(props: ViewProps) {
  const pool = useMemo(() => parsePool(props.level.data), [props.level.data]);
  return pool ? <WaterBoard play={props} pool={pool} /> : null;
}

function WaterBoard({ play, pool }: { play: ViewProps; pool: Pool }) {
  const t = useT();
  const game = useMemo(() => gameOf(pool), [pool]);

  const say = ({ state, moves, before }: Look<State>) => {
    const { at, water, left } = state;
    const level = valveOf(pool.items[at]);
    const place = [
      t("water.at", {
        row: String(Math.floor(at / pool.w) + 1),
        col: String((at % pool.w) + 1),
        z: String(heightOf(pool, at, water)),
      }),
      ...(level === null || !isDry(pool, at, water)
        ? []
        : [t("water.on", { n: String(level) })]),
    ].join(" ");
    if (moves.endsWith(TURN))
      return t("water.turn", { n: String(water), at: place });
    if (before && left.length < before.left.length)
      return t("water.gem", { n: String(left.length), at: place });
    return t(isDry(pool, at, water) ? "water.walk" : "water.swim", {
      at: place,
    });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={pool.w}
      h={pool.h}
      top={topOf(pool)}
      name={t("water.board")}
      say={say}
      under={(state) => under(pool, state)}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id) =>
        cellOf(id) !== state.at
          ? undefined
          : valveOf(pool.items[state.at]) === null
            ? null
            : TURN
      }
      letterOfKey={(_, e) =>
        ["t", "enter", " "].includes(e.key.toLowerCase()) ? TURN : undefined
      }
      items={({ state, moves, bump }) => {
        const dir = facingOf(moves);
        const lean = bump && {
          dir: bump.letter === TURN ? dir : (bump.letter as Dir),
          n: bump.n,
        };
        return itemsOf(pool, state, lean?.dir ?? dir, {
          bump: lean,
          turns: turnsOf(pool, moves),
        });
      }}
    >
      {({ state }) => <Gauge water={state.water} max={MAX_WATER} />}
    </RoomBoard>
  );
}
