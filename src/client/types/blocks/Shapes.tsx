import { DISC_RATIO } from "../../board/size";
import "./shapes.css";

// The blocks board's drawings, in cell units (a cell spans 0..1), shared by
// the view and the guide: a clue's number on its disc, the area badge of the
// rectangle being drawn, and (guide only) a placed block, drawn whole.

/** A clue: its number on a disc, centered in its cell. */
export function ClueDisc({ n }: { n: number }) {
  return (
    <>
      <circle class="blocks__clue-disc" cx={0.5} cy={0.5} r={DISC_RATIO / 2} />
      <text
        class="blocks__clue-num"
        x={0.5}
        y={0.52}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={n >= 10 ? 0.3 : 0.36}
      >
        {n}
      </text>
    </>
  );
}

/**
 * The size of the rectangle being drawn, on a small badge in the outer corner
 * of its first cell (`right`, `down`: that corner's side), so the finger on
 * the other corner never hides it.
 */
export function AreaBadge({
  n,
  right,
  down,
}: {
  n: number;
  right: boolean;
  down: boolean;
}) {
  const cx = right ? 0.8 : 0.2;
  const cy = down ? 0.8 : 0.2;
  return (
    <g class="blocks__badge">
      <circle cx={cx} cy={cy} r={0.22} />
      <text
        x={cx}
        y={cy + 0.01}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={n >= 10 ? 0.24 : 0.3}
      >
        {n}
      </text>
    </g>
  );
}

/** A placed block in the guide: its tint and its edge (red when `err`). */
export function BlockShape({
  x,
  y,
  w,
  h,
  tint,
  err,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  tint: number;
  err?: boolean;
}) {
  return (
    <g class="blocks__block" data-err={err ? "" : undefined}>
      <rect
        class="blocks__block-tint"
        x={x}
        y={y}
        width={w}
        height={h}
        style={{ fill: `var(--board-region-${tint})` }}
      />
      <rect
        class="blocks__block-edge"
        x={x + 0.05}
        y={y + 0.05}
        width={w - 0.1}
        height={h - 0.1}
        rx={0.12}
      />
    </g>
  );
}
