import { useMemo } from "preact/hooks";
import { topOf as heightOf } from "../../../core/room.ts";
import {
  gameOf,
  parseYard,
  type State,
  type Yard,
} from "../../../core/types/rewind-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { backOf, crateOfLetter, letterOn, stayOf } from "./logic.ts";
import { cellOf, itemsOf, topOf, under, WaysBack } from "./Shapes.tsx";

addMessages({
  en: {
    "rewind.board":
      "Rewind board. Arrow keys or W, A, S, D walk one step and push; {keys} sends a crate back to where its last push took it from; Backspace takes your last move back.",
    "rewind.walk": "Walked. {at}",
    "rewind.push": "Pushed crate {n}. {at}",
    "rewind.back": "Crate {n} went back. {at}",
    "rewind.ride": "Crate {n} went back with you on it. {at}",
    "rewind.new": "This crate has no push to go back from.",
    "rewind.held": "Another crate on top holds this one.",
    "rewind.taken":
      "The old place of this crate is not free, or not as high as it was.",
    "rewind.at": "You: row {row}, column {col}, height {z}.",
  },
  vi: {
    "rewind.board":
      "Bàn Tua ngược. Phím mũi tên hoặc W, A, S, D để đi và đẩy từng bước; {keys} để đưa một thùng về chỗ trước cú đẩy cuối của nó; Backspace để lùi lại nước đi của bạn.",
    "rewind.walk": "Đã đi. {at}",
    "rewind.push": "Đã đẩy thùng {n}. {at}",
    "rewind.back": "Thùng {n} đã quay về. {at}",
    "rewind.ride": "Thùng {n} đã quay về, chở theo bạn. {at}",
    "rewind.new": "Thùng này chưa có cú đẩy nào để quay về.",
    "rewind.held": "Thùng này đang bị thùng khác đè lên.",
    "rewind.taken":
      "Chỗ cũ của thùng này chưa trống, hoặc không còn cao như trước.",
    "rewind.at": "Bạn: hàng {row}, cột {col}, độ cao {z}.",
  },
});

export default function RewindView(props: ViewProps) {
  const yard = useMemo(() => parseYard(props.level.data), [props.level.data]);
  return yard ? <RewindBoard play={props} yard={yard} /> : null;
}

function RewindBoard({ play, yard }: { play: ViewProps; yard: Yard }) {
  const t = useT();
  const game = useMemo(() => gameOf(yard), [yard]);

  const say = ({ state, moves, before }: Look<State>) => {
    const { at, crates } = state;
    const place = t("rewind.at", {
      row: String(Math.floor(at / yard.w) + 1),
      col: String((at % yard.w) + 1),
      z: String(heightOf(yard, crates, at)),
    });
    const n = crateOfLetter(moves.slice(-1));
    if (n >= 0)
      return t(at === before?.at ? "rewind.back" : "rewind.ride", {
        n: String(n + 1),
        at: place,
      });
    const pushed = crates.findIndex(
      (c, i) => before && c.cell !== before.crates[i]?.cell,
    );
    return pushed < 0
      ? t("rewind.walk", { at: place })
      : t("rewind.push", { n: String(pushed + 1), at: place });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={yard.w}
      h={yard.h}
      top={topOf(yard)}
      name={t("rewind.board", {
        keys: yard.crates.map((_, n) => n + 1).join(", "),
      })}
      say={say}
      why={(letter, state) => {
        const n = crateOfLetter(letter);
        const stay = n < 0 ? null : stayOf(yard, state, n);
        return stay ? t(`rewind.${stay}`) : undefined;
      }}
      under={(state) => under(yard, state)}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id) => letterOn(yard, state, id)}
      letterOfKey={(_, e) => {
        const n = crateOfLetter(e.key);
        return n >= 0 && n < yard.crates.length ? e.key : undefined;
      }}
      items={({ state, moves, before, bump }) =>
        itemsOf(yard, state, moves, { bump, back: backOf(moves, before) })
      }
      ways={(view, { state }) => (
        <WaysBack yard={yard} state={state} view={view} />
      )}
    />
  );
}
