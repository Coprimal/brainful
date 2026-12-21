import { BOX_H, BOX_W, boxOf, SIZE } from "../../../core/types/sudoku6-sim.ts";
import { Grid } from "../../board/Grid";
import { TapDemo } from "../../help/TapDemo";
import type { GuideProps } from "../registry";
import {
  BANDS,
  BOARD,
  FILLS,
  TAPS,
  TEXT,
  UNIT_LABEL,
  type Unit,
} from "./guide-data";
import "./guide.css";

export { KEYS as keys } from "./guide-data";

// The "sudoku6" guide: a small made-up board drawn with the game's own Grid,
// solved but for three cells, and a small copy of the pad. One at a time, a
// row, a column and a box light up; the hand taps the unit's empty cell, then
// its digit, and the unit flashes complete. Then the check (TapDemo).

const DIGITS = [1, 2, 3, 4, 5, 6];
const CELLS = Array.from({ length: SIZE * SIZE }, (_, i) => ({
  x: i % SIZE,
  y: Math.floor(i / SIZE),
}));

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
  if (!fill) return <Digit d={BOARD[y]?.[x] ?? ""} cls="s6g-given" />;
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

/** Whether cell (x, y) is in the `unit` of the fill at (fx, fy). */
function inUnit(unit: Unit, fx: number, fy: number, x: number, y: number) {
  if (unit === "row") return y === fy;
  if (unit === "col") return x === fx;
  return boxOf(y, x) === boxOf(fy, fx);
}

/** Each band: the unit's cells, tinted on the inset area like the game's
 * highlights (under the digits, off the lines); a green layer for done. */
function Bands() {
  return (
    <>
      {FILLS.map((f, k) => {
        const cells = CELLS.filter((c) => inUnit(f.unit, f.x, f.y, c.x, c.y));
        const rects = (cls: string) => (
          <g class={cls}>
            {cells.map((c) => (
              <rect
                key={`${c.x},${c.y}`}
                x={c.x + 0.04}
                y={c.y + 0.04}
                width={0.92}
                height={0.92}
              />
            ))}
          </g>
        );
        return (
          <g key={f.unit} class="s6g-band" data-band={String(k)}>
            {rects("s6g-band__on")}
            {rects("s6g-band__done")}
          </g>
        );
      })}
    </>
  );
}

const boxLines = [
  ...Array.from({ length: SIZE / BOX_W - 1 }, (_, i) => (i + 1) * BOX_W).map(
    (x) => <line key={`bx${x}`} x1={x} y1={0} x2={x} y2={SIZE} />,
  ),
  ...Array.from({ length: SIZE / BOX_H - 1 }, (_, i) => (i + 1) * BOX_H).map(
    (y) => <line key={`by${y}`} x1={0} y1={y} x2={SIZE} y2={y} />,
  ),
];

export default function Sudoku6Guide({ locale }: GuideProps) {
  return (
    <TapDemo locale={locale} text={TEXT} taps={TAPS} bands={BANDS}>
      <div class="s6g">
        <div class="s6g-tags">
          {FILLS.map((f, k) => (
            <span key={f.unit} class="s6g-tag" data-band={String(k)}>
              {UNIT_LABEL[locale][f.unit]}
            </span>
          ))}
        </div>
        <div class="s6g-board" data-check-at>
          <Grid w={SIZE} h={SIZE} renderCell={renderCell}>
            <Bands />
            <g class="bf-regions-border">{boxLines}</g>
          </Grid>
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
