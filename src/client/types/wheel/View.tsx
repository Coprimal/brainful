import { useMemo } from "preact/hooks";
import type { Dir } from "../../../core/iso.ts";
import {
  gameOf,
  type Hall,
  heightsOf,
  parseHall,
  type State,
} from "../../../core/types/wheel-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { facingOf, letterOn, wheelOf } from "./logic.ts";
import { cellOf, itemsOf, partOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "wheel.board":
      "Turntable board. Arrow keys or W, A, S, D walk one step; {keys} turns a turntable a quarter; Backspace takes it back.",
    "wheel.walk": "Walked. {at}",
    "wheel.gem": "Took a gem, {n} left. {at}",
    "wheel.turn": "Turned turntable {n}. {at}",
    "wheel.at": "Row {row}, column {col}, height {z}.",
  },
  vi: {
    "wheel.board":
      "Bàn xoay. Phím mũi tên hoặc W, A, S, D để đi từng bước; {keys} để xoay bàn xoay một phần tư vòng; Backspace để lùi lại.",
    "wheel.walk": "Đã đi. {at}",
    "wheel.gem": "Đã lấy ngọc, còn {n}. {at}",
    "wheel.turn": "Đã xoay bàn xoay số {n}. {at}",
    "wheel.at": "Hàng {row}, cột {col}, độ cao {z}.",
  },
});

export default function WheelView(props: ViewProps) {
  const hall = useMemo(() => parseHall(props.level.data), [props.level.data]);
  return hall ? <WheelBoard play={props} hall={hall} /> : null;
}

function WheelBoard({ play, hall }: { play: ViewProps; hall: Hall }) {
  const t = useT();
  const game = useMemo(() => gameOf(hall), [hall]);

  const say = ({ state, moves, before }: Look<State>) => {
    const { at, turns, left } = state;
    const place = t("wheel.at", {
      row: String(Math.floor(at / hall.w) + 1),
      col: String((at % hall.w) + 1),
      z: String(heightsOf(hall, turns)[at]),
    });
    const last = moves.slice(-1);
    if (wheelOf(last) >= 0) return t("wheel.turn", { n: last, at: place });
    if (before && left.length < before.left.length)
      return t("wheel.gem", { n: String(left.length), at: place });
    return t("wheel.walk", { at: place });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      name={t("wheel.board", {
        keys: hall.wheels.map((_, n) => n + 1).join(", "),
      })}
      say={say}
      under={(state) => under(hall, state)}
      cellOf={(state, id) => cellOf(hall, state, id)}
      letterOfTap={(state, id) => {
        const part = partOf(id);
        return part
          ? letterOn(hall, state, part.n, cellOf(hall, state, id))
          : undefined;
      }}
      letterOfKey={(_, e) => {
        const n = wheelOf(e.key);
        return n >= 0 && n < hall.wheels.length ? e.key : undefined;
      }}
      items={({ state, moves, bump }) => {
        const dir = facingOf(hall, moves);
        const lean = bump && wheelOf(bump.letter) < 0 && bump;
        return itemsOf(
          hall,
          state,
          lean ? (lean.letter as Dir) : dir,
          lean ? { dir: lean.letter as Dir, n: lean.n } : null,
        );
      }}
    />
  );
}
