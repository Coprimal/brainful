import { type Board, type Gap, wallPath } from "./logic.ts";
import "./shapes.css";

// The maze itself, in cell units, for the board and the guide: the paper, the
// walls as one drawn shape, and an arrow at each of the two gaps.

/** Room around the maze for the arrows, in cell units. */
export const PAD = 0.5;

type ArrowProps = { x: number; y: number; turn: number; out?: boolean };

/** An arrow in the middle of (x, y), pointing right or turned by `turn`. */
export const Arrow = ({ x, y, turn, out }: ArrowProps) => (
  <path
    class={out ? "lab-arrow lab-arrow--out" : "lab-arrow"}
    d="M-.15 -.23L.2 0L-.15 .23Z"
    transform={`translate(${x} ${y}) rotate(${turn})`}
  />
);

/** The arrow of a gap: outside the frame, pointing in or out. */
function GapArrow({ b, gap, out }: { b: Board; gap: Gap; out?: boolean }) {
  const x = gap.cell % b.w;
  const y = Math.floor(gap.cell / b.w);
  const [cx, cy, away] = {
    T: [x + 0.5, -0.27, -90],
    B: [x + 0.5, b.h + 0.27, 90],
    L: [-0.27, y + 0.5, 180],
    R: [b.w + 0.27, y + 0.5, 0],
  }[gap.side] as [number, number, number];
  return <Arrow x={cx} y={cy} turn={out ? away : away + 180} out={out} />;
}

export function Paper({ b }: { b: Board }) {
  return <rect class="lab-paper" width={b.w} height={b.h} rx={0.04} />;
}

/** Over the line, so that it never covers a wall. */
export function Walls({ b }: { b: Board }) {
  return (
    <>
      <path class="lab-walls" d={wallPath(b)} />
      <GapArrow b={b} gap={b.in} />
      <GapArrow b={b} gap={b.out} out />
    </>
  );
}
