import {
  broken,
  type LatinData,
  signCells,
} from "../../../core/types/latin-sim.ts";
import { DigitBoard } from "../../board/DigitBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { clashes, nextHint, peers, reviewGrid } from "./logic.ts";
import { SignMark } from "./Shapes.tsx";

addMessages({
  en: {
    "latin.board": "More or Less board",
    "latin.more": "larger than row {row}, column {col}",
    "latin.less": "smaller than row {row}, column {col}",
  },
  vi: {
    "latin.board": "Bàn Lớn bé",
    "latin.more": "lớn hơn hàng {row}, cột {col}",
    "latin.less": "bé hơn hàng {row}, cột {col}",
  },
});

export default function LatinView(props: ViewProps) {
  const data = props.level.data as LatinData;
  const t = useT();
  const words = (x: number, y: number) =>
    data.signs.flatMap((s) => {
      const [large, small] = signCells(s);
      const say = (key: string, [r, c]: [number, number]) =>
        t(key, { row: String(r + 1), col: String(c + 1) });
      if (large[0] === y && large[1] === x) return say("latin.more", small);
      if (small[0] === y && small[1] === x) return say("latin.less", large);
      return [];
    });
  return (
    <DigitBoard
      view={props}
      data={data}
      label={t("latin.board")}
      review={(submission) => reviewGrid(data, submission)}
      clashes={(grid) => clashes(data.signs, grid)}
      peers={peers}
      hint={(grid) => nextHint(data, grid)}
      words={words}
    >
      {(grid) =>
        data.signs.map((s) => (
          <SignMark
            key={`${s.x},${s.y}${s.side}`}
            s={s}
            err={broken(grid, s)}
          />
        ))
      }
    </DigitBoard>
  );
}
