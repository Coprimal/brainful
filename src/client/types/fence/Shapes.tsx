import type { Board } from "../../../core/types/fence-sim.ts";
import { dotAt } from "./logic.ts";
import "./shapes.css";

// The pieces of the fence board, shared by the view and the guide: the dots,
// a line, a cross on a side and a cell's number. In board units.

const endsOf = (b: Board, side: number) => {
  const [p, q] = b.ends[side] ?? [0, 0];
  return [dotAt(b, p), dotAt(b, q)] as const;
};

export function Dots({
  board,
  wrong = [],
}: {
  board: Board;
  wrong?: readonly number[];
}) {
  return (
    <g class="fence-dots">
      {board.at.map((_, d) => {
        const { x, y } = dotAt(board, d);
        const bad = wrong.includes(d);
        return (
          <circle
            key={`${x},${y}`}
            class={bad ? "is-wrong" : undefined}
            cx={x}
            cy={y}
            r={bad ? 0.13 : 0.065}
          />
        );
      })}
    </g>
  );
}

export function Line({
  board,
  side,
  class: cls = "fence-line",
}: {
  board: Board;
  side: number;
  class?: string;
}) {
  const [p, q] = endsOf(board, side);
  return <line class={cls} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />;
}

export function Cross({ board, side }: { board: Board; side: number }) {
  const [p, q] = endsOf(board, side);
  const x = (p.x + q.x) / 2;
  const y = (p.y + q.y) / 2;
  return (
    <path
      class="fence-cross"
      d={`M${x - 0.09} ${y - 0.09}l0.18 0.18M${x + 0.09} ${y - 0.09}l-0.18 0.18`}
    />
  );
}

export function Clue({
  n,
  state = "open",
}: {
  n: number;
  state?: "done" | "wrong" | "open";
}) {
  return (
    <text class={`fence-clue is-${state}`} x={0.5} y={0.5}>
      {n}
    </text>
  );
}
