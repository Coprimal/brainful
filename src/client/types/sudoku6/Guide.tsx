import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import { BOX, FILLS, TAPS, TEXT } from "./guide-data";
import "./guide.css";

// The "sudoku6" guide: one made-up 2x3 box drawn with the game's own Grid and
// a small copy of the pad. The hand taps an empty cell, then its digit on the
// pad, twice, and the box is complete (TapDemo).

const DIGITS = [1, 2, 3, 4, 5, 6];

function Digit({ d, cls }: { d: string; cls: string }) {
  return (
    <text
      class={cls}
      x={0.5}
      y={0.53}
      text-anchor="middle"
      dominant-baseline="central"
      font-size={0.5}
    >
      {d}
    </text>
  );
}

function renderCell(x: number, y: number) {
  const k = FILLS.findIndex((f) => f.x === x && f.y === y);
  const fill = FILLS[k];
  if (!fill) return <Digit d={BOX[y]?.[x] ?? ""} cls="s6g-given" />;
  // Selected from its cell's tap until its digit lands, then the digit.
  return (
    <>
      <rect
        class="s6g-sel"
        data-tap={`c${x}${y}`}
        data-during={String(2 * k)}
        x={0.04}
        y={0.04}
        width={0.92}
        height={0.92}
      />
      <g data-after={String(2 * k + 1)}>
        <Digit d={fill.d} cls="s6g-user" />
      </g>
    </>
  );
}

export default function Sudoku6Guide({ locale }: GuideProps) {
  return (
    <TapDemo locale={locale} text={TEXT} taps={TAPS}>
      <div class="s6g">
        <div class="s6g-board" data-check-at>
          <Grid w={3} h={2} renderCell={renderCell} />
        </div>
        <div class="bf-pad s6g-pad">
          {DIGITS.map((d) => (
            <span key={d} class="bf-pad__key" data-tap={`k${d}`}>
              {d}
            </span>
          ))}
        </div>
      </div>
    </TapDemo>
  );
}
