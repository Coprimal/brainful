import type { Dot, StrokeData } from "../../../core/types/stroke-sim.ts";
import { boxOf, PAD } from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The pieces of the stroke board, shared by the view and the guide, in the
// figure's own units.

/** The board's frame: the SVG's box, and its width in units. */
export function frameOf(d: StrokeData) {
  const { x, y, w, h } = boxOf(d);
  const across = w + 2 * PAD;
  const down = h + 2 * PAD;
  return { x: x - PAD, y: y - PAD, across, down };
}

export function Frame({ d }: { d: StrokeData }) {
  const { x, y, across, down } = frameOf(d);
  return (
    <rect
      class="stroke-frame"
      x={x + 0.02}
      y={y + 0.02}
      width={across - 0.04}
      height={down - 0.04}
      rx={0.24}
    />
  );
}

export function Line({
  d,
  line,
  class: cls = "stroke-line",
}: {
  d: StrokeData;
  line: number;
  class?: string;
}) {
  const [a, b] = d.lines[line] ?? [0, 0];
  const { x: x1, y: y1 } = d.dots[a] as Dot;
  const { x: x2, y: y2 } = d.dots[b] as Dot;
  return <line class={cls} x1={x1} y1={y1} x2={x2} y2={y2} />;
}

export function Spot({ at }: { at: Dot }) {
  return <circle class="stroke-spot" cx={at.x} cy={at.y} r={0.17} />;
}
