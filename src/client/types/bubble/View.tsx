import { useMemo } from "preact/hooks";
import { topOf as heightOf } from "../../../core/room.ts";
import {
  gameOf,
  type Loft,
  parseLoft,
  type State,
} from "../../../core/types/bubble-sim.ts";
import { type Look, RoomBoard } from "../../board/RoomBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { crateOfLetter, heldBy, letterOn } from "./logic.ts";
import { cellOf, itemsOf, topOf, under } from "./Shapes.tsx";

addMessages({
  en: {
    "bubble.board":
      "Bubbles board. Arrow keys or W, A, S, D walk one step and push; {keys} blows or pops the bubble of a crate; Backspace takes it back.",
    "bubble.walk": "Walked. {at}",
    "bubble.push": "Pushed crate {n}. {at}",
    "bubble.up": "Crate {n} went up in a bubble. {at}",
    "bubble.pop": "The bubble popped, crate {n} is down. {at}",
    "bubble.held": "Another crate on top holds this one down.",
    "bubble.last": "The bubble can't pop: a crate stands on it.",
    "bubble.at": "You: row {row}, column {col}, height {z}.",
  },
  vi: {
    "bubble.board":
      "Bàn Bong bóng. Phím mũi tên hoặc W, A, S, D để đi và đẩy từng bước; {keys} để thổi hoặc làm vỡ bong bóng của một thùng; Backspace để lùi lại.",
    "bubble.walk": "Đã đi. {at}",
    "bubble.push": "Đã đẩy thùng {n}. {at}",
    "bubble.up": "Bong bóng đã nâng thùng {n} lên. {at}",
    "bubble.pop": "Bong bóng vỡ, thùng {n} rơi xuống. {at}",
    "bubble.held": "Thùng này đang bị thùng khác đè lên.",
    "bubble.last": "Bong bóng chưa vỡ được: có thùng khác đè lên nó.",
    "bubble.at": "Bạn: hàng {row}, cột {col}, độ cao {z}.",
  },
});

export default function BubbleView(props: ViewProps) {
  const loft = useMemo(() => parseLoft(props.level.data), [props.level.data]);
  return loft ? <BubbleBoard play={props} loft={loft} /> : null;
}

function BubbleBoard({ play, loft }: { play: ViewProps; loft: Loft }) {
  const t = useT();
  const game = useMemo(() => gameOf(loft), [loft]);

  const say = ({ state, moves, before }: Look<State>) => {
    const { at, crates, up } = state;
    const place = t("bubble.at", {
      row: String(Math.floor(at / loft.w) + 1),
      col: String((at % loft.w) + 1),
      z: String(heightOf(loft, crates, at)),
    });
    const n = crateOfLetter(moves.slice(-1));
    if (n >= 0)
      return t(up === n ? "bubble.up" : "bubble.pop", {
        n: String(n + 1),
        at: place,
      });
    const pushed = crates.findIndex(
      (c, i) => before && c.cell !== before.crates[i]?.cell,
    );
    return pushed < 0
      ? t("bubble.walk", { at: place })
      : t("bubble.push", { n: String(pushed + 1), at: place });
  };

  return (
    <RoomBoard
      play={play}
      game={game}
      w={loft.w}
      h={loft.h}
      top={topOf(loft)}
      name={t("bubble.board", {
        keys: loft.crates.map((_, n) => n + 1).join(", "),
      })}
      say={say}
      why={(letter, state) => {
        const n = crateOfLetter(letter);
        if (n < 0) return undefined;
        return t(
          heldBy(loft, state, n) === n && state.up !== n
            ? "bubble.held"
            : "bubble.last",
        );
      }}
      under={(state) => under(loft, state)}
      cellOf={(_, id) => cellOf(id)}
      letterOfTap={(state, id) => letterOn(loft, state, id)}
      letterOfKey={(_, e) => {
        const n = crateOfLetter(e.key);
        return n >= 0 && n < loft.crates.length ? e.key : undefined;
      }}
      items={({ state, moves, bump }) => itemsOf(loft, state, moves, bump)}
    />
  );
}
