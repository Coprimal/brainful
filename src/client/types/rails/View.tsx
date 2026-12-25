import { useMemo } from "preact/hooks";
import { topOf as heightOf } from "../../../core/room.ts";
import {
  blocksOf,
  gameOf,
  parseYard,
  type State,
  type Yard,
} from "../../../core/types/rails-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { blockOfLetter, facingOf, letterOn } from "./logic.ts";
import { cellOf, itemsOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "rails.board":
      "On Rails board. Arrow keys or W, A, S, D walk one step; {keys} sends a block to the other end of its rail; Backspace takes it back.",
    "rails.walk": "Walked. {at}",
    "rails.gem": "Took a gem, {n} left. {at}",
    "rails.move": "Block {n} moved. {at}",
    "rails.stuck": "Block {n} can't start: something is in its way.",
    "rails.at": "Row {row}, column {col}, height {z}.",
  },
  vi: {
    "rails.board":
      "Bàn Trên ray. Phím mũi tên hoặc W, A, S, D để đi từng bước; {keys} để đưa một khối sang đầu ray bên kia; Backspace để lùi lại.",
    "rails.walk": "Đã đi. {at}",
    "rails.gem": "Đã lấy ngọc, còn {n}. {at}",
    "rails.move": "Khối {n} đã chạy. {at}",
    "rails.stuck": "Khối {n} không chạy được: có thứ chắn đường.",
    "rails.at": "Hàng {row}, cột {col}, độ cao {z}.",
  },
});

export default function RailsView(props: ViewProps) {
  const yard = useMemo(() => parseYard(props.level.data), [props.level.data]);
  return yard ? <RailsBoard play={props} yard={yard} /> : null;
}

function RailsBoard({ play, yard }: { play: ViewProps; yard: Yard }) {
  const t = useT();
  const game = useMemo(() => gameOf(yard), [yard]);

  const say = ({ state, moves, before }: Look<State>) => {
    const { at, gone, left } = state;
    const place = t("rails.at", {
      row: String(Math.floor(at / yard.w) + 1),
      col: String((at % yard.w) + 1),
      z: String(heightOf(yard, blocksOf(yard, gone), at)),
    });
    const last = moves.slice(-1);
    if (blockOfLetter(last) >= 0)
      return t("rails.move", { n: last, at: place });
    if (before && left.length < before.left.length)
      return t("rails.gem", { n: String(left.length), at: place });
    return t("rails.walk", { at: place });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={yard.w}
      h={yard.h}
      top={topOf(yard)}
      name={t("rails.board", {
        keys: yard.rails.map((_, n) => n + 1).join(", "),
      })}
      say={say}
      refused={(letter) =>
        blockOfLetter(letter) < 0 ? undefined : t("rails.stuck", { n: letter })
      }
      under={(state) => under(yard, state)}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id) => letterOn(yard, state, id)}
      letterOfKey={(_, e) => {
        const n = blockOfLetter(e.key);
        return n >= 0 && n < yard.rails.length ? e.key : undefined;
      }}
      items={({ state, moves, bump }) =>
        itemsOf(yard, state, facingOf(moves), bump)
      }
    />
  );
}
