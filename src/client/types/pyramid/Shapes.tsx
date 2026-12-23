import {
  BLOCK_H,
  BLOCK_W,
  type Block as BlockData,
  FRAME_X,
  FRAME_Y,
  labelOf,
  STEP_X,
} from "./logic.ts";
import "../../board/board.css";
import "./shapes.css";

// The pyramid board's drawings, for the view and the guide, in board units.

const box = {
  x: -BLOCK_W / 2,
  y: -BLOCK_H / 2,
  width: BLOCK_W,
  height: BLOCK_H,
  rx: 0.16,
};

/** A block around (0, 0). */
export const Block = ({ block }: { block: BlockData }) => (
  <g class="pyramid-block">
    <rect {...box} />
    <text y={0.16}>
      <tspan class={block.op === "x" ? "pyramid-times" : undefined}>
        {labelOf(block).slice(0, 1)}
      </tspan>
      {block.n}
    </text>
  </g>
);

/** The empty place of a block, in the pyramid or in a row. */
export const Place = () => <rect class="pyramid-place" {...box} />;

/** The number that a row must make. */
export const Target = ({ n }: { n: number }) => (
  <g class="pyramid-target">
    <rect {...box} rx={BLOCK_H / 2} />
    <text y={0.16}>{n}</text>
  </g>
);

/** The frame around `places` places in a row, the first of them at (0, 0). */
export const Frame = ({ places }: { places: number }) => (
  <rect
    class="pyramid-frame"
    x={box.x - FRAME_X}
    y={box.y - FRAME_Y}
    width={STEP_X * (places - 1) + BLOCK_W + 2 * FRAME_X}
    height={BLOCK_H + 2 * FRAME_Y}
    rx={0.26}
  />
);

/** One fold of the line under a product: half its length, and its height. */
const FOLD = 0.1;
const FOLD_H = 0.07;

/** The folded line under blocks that are multiplied, from one middle to
 * another. */
export const Product = ({
  from,
  to,
  y,
}: {
  from: number;
  to: number;
  y: number;
}) => {
  const [start, end] = [from - 0.32, to + 0.32];
  const folds = 2 * Math.round((end - start) / FOLD / 2);
  const step = (end - start) / folds;
  const points = Array.from(
    { length: folds + 1 },
    (_, i) => `${start + i * step},${i % 2 ? FOLD_H : 0}`,
  );
  return (
    <polyline
      class="pyramid-product"
      transform={`translate(0 ${y + BLOCK_H / 2 + 0.13})`}
      points={points.join(" ")}
    />
  );
};
