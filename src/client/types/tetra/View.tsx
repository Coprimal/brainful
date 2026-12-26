import { useMemo } from "preact/hooks";
import { LayerBoard } from "../../board/LayerBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { puzzleOf, SHAPE, type TetraData } from "./logic.ts";
import { SKIN } from "./Shapes.tsx";

addMessages({
  en: {
    "tetra.board":
      "Color Pyramid board. Arrow keys move the mark from sticker to sticker, 1, 2 and 3 turn the three parts it lies in, with Shift the other way, Backspace takes the last turn back.",
    "tetra.corner0": "top corner",
    "tetra.corner1": "front corner",
    "tetra.corner2": "left corner",
    "tetra.corner3": "right corner",
    "tetra.t": "Tip of the {corner}",
    "tetra.r": "Row and tip of the {corner}",
    "tetra.b": "Layer across from the {corner}",
    "tetra.clockwise": "{part}, a third clockwise",
    "tetra.back": "{part}, a third counterclockwise",
    "tetra.sticker": "{color}, {side}",
    "tetra.a": "yellow",
    "tetra.b0": "blue",
    "tetra.c": "red",
    "tetra.d": "green",
    "tetra.side0": "bottom",
    "tetra.side1": "back side",
    "tetra.side2": "right side",
    "tetra.side3": "left side",
  },
  vi: {
    "tetra.board":
      "Bàn Kim tự tháp màu. Phím mũi tên để chuyển dấu qua từng ô màu, phím 1, 2, 3 để xoay ba phần chứa ô đó, thêm Shift để xoay ngược lại, Backspace để lùi lại một lần xoay.",
    "tetra.corner0": "góc trên",
    "tetra.corner1": "góc trước",
    "tetra.corner2": "góc trái",
    "tetra.corner3": "góc phải",
    "tetra.t": "Chóp của {corner}",
    "tetra.r": "Hàng và chóp của {corner}",
    "tetra.b": "Lớp đối diện {corner}",
    "tetra.clockwise": "{part}, một phần ba vòng theo chiều kim đồng hồ",
    "tetra.back": "{part}, một phần ba vòng ngược chiều kim đồng hồ",
    "tetra.sticker": "{color}, {side}",
    "tetra.a": "vàng",
    "tetra.b0": "xanh lam",
    "tetra.c": "đỏ",
    "tetra.d": "xanh lục",
    "tetra.side0": "mặt dưới",
    "tetra.side1": "mặt sau",
    "tetra.side2": "mặt phải",
    "tetra.side3": "mặt trái",
  },
});

/** Room for the pyramid on every turn of the view. */
const ROOM = { w: 4.6, h: 4.6, top: 3.4 };

const COLORS = {
  a: "tetra.a",
  b: "tetra.b0",
  c: "tetra.c",
  d: "tetra.d",
} as const;

export default function TetraView(props: ViewProps) {
  const data = props.level.data as TetraData;
  const t = useT();
  const puzzle = useMemo(() => puzzleOf(data), [data]);
  const { sideOf } = puzzle.solid;
  return (
    <LayerBoard
      play={props}
      puzzle={puzzle}
      shape={SHAPE}
      skin={SKIN}
      room={ROOM}
      name={t("tetra.board")}
      turnText={({ on, by }) =>
        t(by > 0 ? "tetra.clockwise" : "tetra.back", {
          part: t(`tetra.${on[1] as "t"}`, {
            corner: t(`tetra.corner${on[0] as "0"}`),
          }),
        })
      }
      stickerText={(i, color) =>
        t("tetra.sticker", {
          color: t(COLORS[color as "a"]),
          side: t(`tetra.side${(sideOf[i] ?? 0) as 0}`),
        })
      }
    />
  );
}
