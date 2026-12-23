import { useMemo } from "preact/hooks";
import { MoveBoard } from "../../board/MoveBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { boardOf, gameOf, type PegsData } from "./logic.ts";
import { Hole, Peg } from "./Shapes.tsx";

// The pegs board: the shared MoveBoard with pegs in holes, and how many are
// left.

addMessages({
  en: {
    "pegs.board":
      "Last Peg board. Arrow keys move, Space picks a peg up, then an arrow key jumps. Backspace takes the last jump back.",
    "pegs.peg": "peg",
    "pegs.hole": "empty hole",
    "pegs.left": "{n} pegs left",
    "pegs.leftOne": "Just one peg left",
    "pegs.dead": "No way to finish from here. Undo or reset.",
    "pegs.back":
      "A single peg can't be left from there, so the hint went back.",
  },
  vi: {
    "pegs.board":
      "Bàn Viên cuối cùng. Phím mũi tên để di chuyển, phím cách để nhấc một viên, rồi mũi tên để nhảy. Backspace để lùi lại một bước.",
    "pegs.peg": "có viên",
    "pegs.hole": "lỗ trống",
    "pegs.left": "Còn {n} viên",
    "pegs.leftOne": "Chỉ còn một viên",
    "pegs.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
    "pegs.back": "Từ đó không thể còn một viên, nên gợi ý đã lùi lại.",
  },
});

export default function PegsView(props: ViewProps) {
  const { data, difficulty } = props.level;
  const game = useMemo(
    () => gameOf(boardOf(data as PegsData), difficulty === "hard"),
    [data, difficulty],
  );
  const t = useT();
  return (
    <MoveBoard
      {...props}
      game={game}
      name={t("pegs.board")}
      say={(piece) => t(piece ? "pegs.peg" : "pegs.hole")}
      ground={() => <Hole />}
      draw={(_, isLost) => <Peg class={isLost ? "is-dead" : undefined} />}
      note={(n, isLost) => {
        if (isLost) return t("pegs.dead");
        return n === 1 ? t("pegs.leftOne") : t("pegs.left", { n: String(n) });
      }}
      back={t("pegs.back")}
    />
  );
}
