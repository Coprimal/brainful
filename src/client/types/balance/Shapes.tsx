import type { Mark } from "../../../core/types/balance-sim.ts";
import "./shapes.css";

// The balance board's drawings, in cell units (a cell spans 0..1), shared by
// the view and the guide: the two symbols (58% of a cell) and an edge mark.

/** Half the symbol's size: 0.58 of a cell across. */
const HALF = 0.29;

/** The circle (`0`) or the square (`1`), centered in its cell. */
export function Shape({ v }: { v: string }) {
  if (v === "0")
    return <circle class="balance__a" cx={0.5} cy={0.5} r={HALF} />;
  return (
    <rect
      class="balance__b"
      x={0.5 - HALF}
      y={0.5 - HALF}
      width={2 * HALF}
      height={2 * HALF}
      rx={0.11}
    />
  );
}

/** Backdrop radius: under 0.2, so it clears a symbol's edge (0.21). */
const BG_R = 0.14;
const G = 0.065;

/** A mark's `=` or `×` on a small backdrop, centered on its edge (board
 * units, so draw it among the Grid's children). */
export function MarkGlyph({ m, err }: { m: Mark; err?: boolean }) {
  const cx = m.side === "r" ? m.x + 1 : m.x + 0.5;
  const cy = m.side === "r" ? m.y + 0.5 : m.y + 1;
  const d =
    m.kind === "="
      ? `M${-G} ${-0.035}h${2 * G}M${-G} ${0.035}h${2 * G}`
      : `M${-G * 0.8} ${-G * 0.8}l${1.6 * G} ${1.6 * G}M${G * 0.8} ${-G * 0.8}l${-1.6 * G} ${1.6 * G}`;
  return (
    <g
      class="balance__mark"
      transform={`translate(${cx} ${cy})`}
      data-err={err ? "" : undefined}
    >
      <circle class="balance__mark-bg" r={BG_R} />
      <path class="balance__mark-glyph" d={d} />
    </g>
  );
}
