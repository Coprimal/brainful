import { useMemo } from "preact/hooks";
import type { Dir } from "../../../core/iso.ts";
import {
  type Ground,
  gameOf,
  parseGround,
  type State,
} from "../../../core/types/sink-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { facingOf, sankTo } from "./logic.ts";
import { cellOf, itemsOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "sink.board":
      "Soft Ground board. Arrow keys or W, A, S, D walk one step; Backspace takes it back.",
    "sink.walk": "Walked.",
    "sink.gem": "Took a gem, {n} left.",
    "sink.sank": "The cell you left sank to height {z}.",
    "sink.at": "Row {row}, column {col}, height {z}.",
    "sink.soft": "Soft cell.",
  },
  vi: {
    "sink.board":
      "Bàn Đất lún. Phím mũi tên hoặc W, A, S, D để đi từng bước; Backspace để lùi lại.",
    "sink.walk": "Đã đi.",
    "sink.gem": "Đã lấy ngọc, còn {n}.",
    "sink.sank": "Ô vừa rời đi lún xuống độ cao {z}.",
    "sink.at": "Hàng {row}, cột {col}, độ cao {z}.",
    "sink.soft": "Ô lún được.",
  },
});

export default function SinkView(props: ViewProps) {
  const room = useMemo(() => parseGround(props.level.data), [props.level.data]);
  return room ? <SinkBoard play={props} room={room} /> : null;
}

function SinkBoard({ play, room }: { play: ViewProps; room: Ground }) {
  const t = useT();
  const game = useMemo(() => gameOf(room), [room]);

  const say = ({ state, before }: Look<State>) => {
    const { at, high, left } = state;
    const sank = sankTo(state, before);
    return [
      before && left.length < before.left.length
        ? t("sink.gem", { n: String(left.length) })
        : t("sink.walk"),
      ...(sank === null ? [] : [t("sink.sank", { z: String(sank) })]),
      t("sink.at", {
        row: String(Math.floor(at / room.w) + 1),
        col: String((at % room.w) + 1),
        z: String(high[at]),
      }),
      ...(room.soft.includes(at) && high[at] ? [t("sink.soft")] : []),
    ].join(" ");
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={room.w}
      h={room.h}
      top={topOf(room)}
      name={t("sink.board")}
      say={say}
      under={under}
      cellOf={(_, id) => cellOf(id)}
      items={({ state, moves, bump }) => {
        const lean = bump && { dir: bump.letter as Dir, n: bump.n };
        return itemsOf(room, state, lean?.dir ?? facingOf(moves), lean);
      }}
    />
  );
}
