import { useMemo } from "preact/hooks";
import { MoveBoard } from "../../board/MoveBoard";
import { PAD } from "../../board/Outline";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { boardOf, gameOf, kindAt, type SwapData } from "./logic.ts";
import { Cell, Picture, Piece } from "./Shapes.tsx";
import "./view.css";

// The swap board: the shared MoveBoard with two kinds of pieces, and the goal
// as a small picture beside it (above it on phones).

addMessages({
  en: {
    "swap.board":
      "Trading Places board. Arrow keys move over the cells, Space moves the piece there; with two ways, an arrow then chooses. Backspace takes the last move back.",
    "swap.goal": "Goal",
    "swap.a": "ring piece",
    "swap.b": "dot piece",
    "swap.empty": "empty",
    "swap.row": "row {row}: {cells}",
    "swap.back": "Too many moves by now, so the hint went back to the start.",
  },
  vi: {
    "swap.board":
      "Bàn Đổi chỗ. Phím mũi tên để đi qua các ô, phím cách để di chuyển quân ở đó; nếu có hai hướng thì bấm thêm mũi tên để chọn. Backspace để lùi lại một nước.",
    "swap.goal": "Đích",
    "swap.a": "quân vòng",
    "swap.b": "quân chấm",
    "swap.empty": "trống",
    "swap.row": "hàng {row}: {cells}",
    "swap.back": "Đã đi quá nhiều nước, nên gợi ý quay về lúc đầu.",
  },
});

/** One cell of the goal's picture, in px. */
const GOAL_CELL = 21;

export default function SwapView(props: ViewProps) {
  const { data } = props.level;
  const b = useMemo(() => boardOf(data as SwapData), [data]);
  const game = useMemo(() => gameOf(b), [b]);
  const t = useT();
  const word = (kind: "a" | "b" | null) =>
    t(kind ? `swap.${kind}` : "swap.empty");
  const rows = (data as SwapData).goal.map((r, y) =>
    t("swap.row", {
      row: String(y + 1),
      cells: [...r]
        .flatMap((c, x) => (c === "#" ? [] : word(kindAt(r, x))))
        .join(", "),
    }),
  );
  return (
    <div class="swap">
      <figure
        class="swap-goal"
        role="img"
        aria-label={`${t("swap.goal")}: ${rows.join("; ")}`}
      >
        <figcaption>{t("swap.goal")}</figcaption>
        <span style={{ width: `${(b.w + 2 * PAD) * GOAL_CELL}px` }}>
          <Picture b={b} s={b.goal} />
        </span>
      </figure>
      <MoveBoard
        {...props}
        game={game}
        name={t("swap.board")}
        say={(p) => word(p ? kindAt(b.start, p.id) : null)}
        ground={(i, p) => (
          <Cell isRight={p && kindAt(b.start, p.id) === kindAt(b.goal, i)} />
        )}
        draw={(p) => <Piece kind={kindAt(b.start, p.id) ?? "a"} />}
        back={t("swap.back")}
        quick
      />
    </div>
  );
}
