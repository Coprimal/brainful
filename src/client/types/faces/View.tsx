import { useMemo } from "preact/hooks";
import { LayerBoard } from "../../board/LayerBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { edgeOf, type FacesData, layerOf, puzzleOf, shapeOf } from "./logic.ts";
import { SKIN } from "./Shapes.tsx";

addMessages({
  en: {
    "faces.board":
      "Color Cube board. Arrow keys move the mark from sticker to sticker, Shift and an arrow turns its layer that way, Backspace takes the last turn back.",
    "faces.x.low": "Left layer",
    "faces.x.middle": "Middle layer between left and right",
    "faces.x.high": "Right layer",
    "faces.y.low": "Back layer",
    "faces.y.middle": "Middle layer between back and front",
    "faces.y.high": "Front layer",
    "faces.z.low": "Lowest layer",
    "faces.z.middle": "Middle layer between lowest and top",
    "faces.z.high": "Top layer",
    "faces.clockwise": "{layer}, a quarter clockwise",
    "faces.back": "{layer}, a quarter counterclockwise",
    "faces.half": "{layer}, a half turn",
    "faces.sticker": "{color}, {side}",
    "faces.a": "blue",
    "faces.b": "green",
    "faces.c": "violet",
    "faces.d": "red",
    "faces.e": "white",
    "faces.f": "yellow",
    "faces.side0": "left side",
    "faces.side1": "right side",
    "faces.side2": "back",
    "faces.side3": "front",
    "faces.side4": "bottom",
    "faces.side5": "top",
  },
  vi: {
    "faces.board":
      "Bàn Khối sáu màu. Phím mũi tên để chuyển dấu qua từng ô màu, Shift và mũi tên để xoay lớp của ô đó theo hướng ấy, Backspace để lùi lại một lần xoay.",
    "faces.x.low": "Lớp bên trái",
    "faces.x.middle": "Lớp giữa trái và phải",
    "faces.x.high": "Lớp bên phải",
    "faces.y.low": "Lớp sau",
    "faces.y.middle": "Lớp giữa sau và trước",
    "faces.y.high": "Lớp trước",
    "faces.z.low": "Lớp dưới cùng",
    "faces.z.middle": "Lớp giữa trên và dưới",
    "faces.z.high": "Lớp trên cùng",
    "faces.clockwise": "{layer}, một phần tư vòng theo chiều kim đồng hồ",
    "faces.back": "{layer}, một phần tư vòng ngược chiều kim đồng hồ",
    "faces.half": "{layer}, nửa vòng",
    "faces.sticker": "{color}, {side}",
    "faces.a": "xanh lam",
    "faces.b": "xanh lục",
    "faces.c": "tím",
    "faces.d": "đỏ",
    "faces.e": "trắng",
    "faces.f": "vàng",
    "faces.side0": "mặt trái",
    "faces.side1": "mặt phải",
    "faces.side2": "mặt sau",
    "faces.side3": "mặt trước",
    "faces.side4": "mặt dưới",
    "faces.side5": "mặt trên",
  },
});

/** Room for the cube on every turn of the view, and the picture beside it. */
const roomFor = (edge: number) => ({
  w: edge + 0.9,
  h: edge + 0.9,
  top: edge * 0.85,
});

export default function FacesView(props: ViewProps) {
  const data = props.level.data as FacesData;
  const t = useT();
  const puzzle = useMemo(() => puzzleOf(data), [data]);
  const { sideOf } = puzzle.solid;
  const edge = edgeOf(data.size);
  return (
    <LayerBoard
      play={props}
      puzzle={puzzle}
      shape={shapeOf(data.size, edge)}
      skin={SKIN}
      room={roomFor(edge)}
      name={t("faces.board")}
      turnText={({ on, by }) => {
        const way = Math.abs(by) === 2 ? "half" : by > 0 ? "clockwise" : "back";
        return t(`faces.${way}`, {
          layer: t(`faces.${layerOf(data.size, on)}`),
        });
      }}
      stickerText={(i, color) =>
        t("faces.sticker", {
          color: t(`faces.${color as "a"}`),
          side: t(`faces.side${(sideOf[i] ?? 0) as 0}`),
        })
      }
    />
  );
}
