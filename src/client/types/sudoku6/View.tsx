import type { JSX } from "preact";
import {
  BOX_H,
  BOX_W,
  SIZE,
  type Sudoku6Data,
} from "../../../core/types/sudoku6-sim.ts";
import { DigitBoard } from "../../board/DigitBoard";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { clashes, nextHint, peers, reviewGrid } from "./logic.ts";

addMessages({
  en: { "sudoku6.board": "Sudoku board" },
  vi: { "sudoku6.board": "Bàn Sudoku" },
});

const boxLines: JSX.Element[] = [];
for (let x = BOX_W; x < SIZE; x += BOX_W)
  boxLines.push(<line key={`bx${x}`} x1={x} y1={0} x2={x} y2={SIZE} />);
for (let y = BOX_H; y < SIZE; y += BOX_H)
  boxLines.push(<line key={`by${y}`} x1={0} y1={y} x2={SIZE} y2={y} />);

export default function Sudoku6View(props: ViewProps) {
  const data = props.level.data as Sudoku6Data;
  const t = useT();
  return (
    <DigitBoard
      view={props}
      data={data}
      label={t("sudoku6.board")}
      review={(submission) => reviewGrid(data, submission)}
      clashes={clashes}
      peers={peers}
      hint={(grid) => nextHint(data, grid)}
    >
      {() => <g class="bf-regions-border">{boxLines}</g>}
    </DigitBoard>
  );
}
