import {
  BLOCK_H,
  BLOCK_W,
  type Block as BlockData,
  FRAME,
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
    <text y={0.17}>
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
    <text y={0.17}>{n}</text>
  </g>
);

/** The frame around `places` places in a row, the first of them at (0, 0). */
export const Frame = ({ places }: { places: number }) => (
  <rect
    class="pyramid-frame"
    x={box.x - FRAME}
    y={box.y - FRAME}
    width={STEP_X * (places - 1) + BLOCK_W + 2 * FRAME}
    height={BLOCK_H + 2 * FRAME}
    rx={0.26}
  />
);

/** The line under blocks that are multiplied, from one middle to another. */
export const Product = ({
  from,
  to,
  y,
}: {
  from: number;
  to: number;
  y: number;
}) => (
  <path
    class="pyramid-product"
    d={`M${from - 0.3} ${y + BLOCK_H / 2 + 0.075}H${to + 0.3}`}
  />
);
