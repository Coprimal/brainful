import { useMemo } from "preact/hooks";
import { project } from "../../../core/iso.ts";
import { topOf as heightOf } from "../../../core/room.ts";
import {
  FORCE,
  gameOf,
  type Hall,
  parseHall,
  type State,
} from "../../../core/types/magnet-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { flightOf, forceOf, hiddenOf, letterOn } from "./logic.ts";
import { Beam, cellOf, itemsOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "magnet.board":
      "Magnet board. Arrow keys or W, A, S, D walk one step; with Shift they use the magnet that way; Backspace takes it back.",
    "magnet.walk": "Walked. {at}",
    "magnet.pulled": "The block came to you. {at}",
    "magnet.driven": "The block flew away. {at}",
    "magnet.none": "The magnet moves nothing that way.",
    "magnet.hidden": "Another block is in between.",
    "magnet.at": "Row {row}, column {col}, height {z}.",
  },
  vi: {
    "magnet.board":
      "Bàn Nam châm. Phím mũi tên hoặc W, A, S, D để đi từng bước; giữ thêm Shift để dùng nam châm về hướng đó; Backspace để lùi lại.",
    "magnet.walk": "Đã đi. {at}",
    "magnet.pulled": "Khối đã bay tới cạnh bạn. {at}",
    "magnet.driven": "Khối đã bay ra xa. {at}",
    "magnet.none": "Nam châm không dời được gì về hướng đó.",
    "magnet.hidden": "Có khối khác chắn ở giữa.",
    "magnet.at": "Hàng {row}, cột {col}, độ cao {z}.",
  },
});

export default function MagnetView(props: ViewProps) {
  const hall = useMemo(() => parseHall(props.level.data), [props.level.data]);
  return hall ? <MagnetBoard play={props} hall={hall} /> : null;
}

function MagnetBoard({ play, hall }: { play: ViewProps; hall: Hall }) {
  const t = useT();
  const game = useMemo(() => gameOf(hall), [hall]);

  const say = ({ state, moves, before }: Look<State>) => {
    const at = (cell: number, z: number) =>
      t("magnet.at", {
        row: String(Math.floor(cell / hall.w) + 1),
        col: String((cell % hall.w) + 1),
        z: String(z),
      });
    const n = forceOf(moves.slice(-1))
      ? (flightOf(hall, state, before)?.n ?? -1)
      : -1;
    const block = state.blocks[n];
    if (block)
      return t(hall.isPulled[n] ? "magnet.pulled" : "magnet.driven", {
        at: at(block.cell, block.z),
      });
    return t("magnet.walk", {
      at: at(state.at, heightOf(hall, state.blocks, state.at)),
    });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      name={t("magnet.board")}
      say={say}
      refused={(letter) => (forceOf(letter) ? t("magnet.none") : undefined)}
      why={(letter) => (hiddenOf(letter) < 0 ? undefined : t("magnet.hidden"))}
      under={(state) => under(hall, state)}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id) => letterOn(hall, state, id)}
      letterOfShift={(dir) => FORCE[dir]}
      over={(view, { state, bump }) => (
        <Beam
          hall={hall}
          state={state}
          bump={bump}
          at={(x, y, z) => project(view, x, y, z)}
        />
      )}
      items={({ state, moves, before, bump }) =>
        itemsOf(hall, state, moves, before, bump)
      }
    />
  );
}
