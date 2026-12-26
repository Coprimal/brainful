import { useMemo } from "preact/hooks";
import type { Dir } from "../../../core/iso.ts";
import {
  gameOf,
  type Hall,
  heightIn,
  parseHall,
  type State,
} from "../../../core/types/lift-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { changesOf, pushedOf } from "./logic.ts";
import { cellOf, itemsOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "lift.board":
      "Lifts board. Arrow keys or W, A, S, D walk one step and push; Backspace takes your last move back.",
    "lift.walk": "Walked.",
    "lift.push": "Pushed crate {n}.",
    "lift.p.up": "The lifts with a diamond went up.",
    "lift.p.down": "The lifts with a diamond went down.",
    "lift.q.up": "The lifts with a ring went up.",
    "lift.q.down": "The lifts with a ring went down.",
    "lift.at": "You: row {row}, column {col}, height {z}.",
  },
  vi: {
    "lift.board":
      "Bàn Bệ nâng. Phím mũi tên hoặc W, A, S, D để đi và đẩy từng bước; Backspace để lùi lại nước đi của bạn.",
    "lift.walk": "Đã đi.",
    "lift.push": "Đã đẩy thùng {n}.",
    "lift.p.up": "Các bệ hình thoi đã nâng lên.",
    "lift.p.down": "Các bệ hình thoi đã hạ xuống.",
    "lift.q.up": "Các bệ hình vòng tròn đã nâng lên.",
    "lift.q.down": "Các bệ hình vòng tròn đã hạ xuống.",
    "lift.at": "Bạn: hàng {row}, cột {col}, độ cao {z}.",
  },
});

export default function LiftView(props: ViewProps) {
  const hall = useMemo(() => parseHall(props.level.data), [props.level.data]);
  return hall ? <LiftBoard play={props} hall={hall} /> : null;
}

function LiftBoard({ play, hall }: { play: ViewProps; hall: Hall }) {
  const t = useT();
  const game = useMemo(() => gameOf(hall), [hall]);

  const say = ({ state, before }: Look<State>) => {
    const { at } = state;
    const place = t("lift.at", {
      row: String(Math.floor(at / hall.w) + 1),
      col: String((at % hall.w) + 1),
      z: String(heightIn(hall, state, at)),
    });
    const n = pushedOf(state, before);
    return [
      n < 0 ? t("lift.walk") : t("lift.push", { n: String(n + 1) }),
      ...changesOf(hall, state, before).map(({ color, isUp }) =>
        t(`lift.${color}.${isUp ? "up" : "down"}`),
      ),
      place,
    ].join(" ");
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={hall.w}
      h={hall.h}
      top={topOf(hall)}
      name={t("lift.board")}
      say={say}
      under={(state) => under(hall, state)}
      cellOf={cellOf}
      items={({ state, moves, before, bump }) =>
        itemsOf(hall, state, moves, {
          before,
          bump: bump && { dir: bump.letter as Dir, n: bump.n },
        })
      }
    />
  );
}
