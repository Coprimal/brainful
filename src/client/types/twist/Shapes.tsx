import { Tile } from "../../board/tiles";
import { blockOf, dotOf, type State } from "./logic.ts";
import "./shapes.css";

// The twist board's own drawings, in cell units, shared by the view and the
// guide: a block to be turned, its frame and its dot.

/** The tiles of a block as one piece round (0, 0), to be turned. */
export const Block = ({
  n,
  s,
  block,
}: {
  n: number;
  s: State;
  block: string;
}) => {
  const [a, b, c, d] = blockOf(n, block);
  return (
    <>
      <rect class="twist-plate" x={-1} y={-1} width={2} height={2} rx={0.2} />
      {[a, b, d, c].map((at, i) => (
        <g
          key={i % 2 ? `r${i}` : `l${i}`}
          transform={`translate(${(i % 2) - 1} ${i < 2 ? -1 : 0})`}
        >
          <Tile color={s[at ?? 0] ?? ""} even />
        </g>
      ))}
    </>
  );
};

/** To the dot of a block. */
export const toDot = (block: string) => {
  const { x, y } = dotOf(block);
  return `translate(${x} ${y})`;
};

export const Dot = () => <circle class="twist-dot" r={0.115} />;

/** Round the four cells of a block, about (0, 0). */
export const Frame = ({ class: name }: { class: string }) => (
  <rect class={name} x={-0.99} y={-0.99} width={1.98} height={1.98} rx={0.21} />
);
