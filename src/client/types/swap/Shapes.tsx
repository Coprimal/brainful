import type { Cells } from "../../board/moves.ts";
import { Outline, viewOf } from "../../board/Outline";
import { type Kind, kindAt, type State } from "./logic.ts";
import "./shapes.css";

// The swap board's drawings, in their cell (0..1), shared by the view and the
// guide: a cell with its tick, the two kinds of pieces, and a small picture.

/** A cell; `isRight`: its piece stands as in the goal. */
export const Cell = ({ isRight }: { isRight?: boolean }) => (
  <>
    <rect
      class="swap-cell"
      x={0.06}
      y={0.06}
      width={0.88}
      height={0.88}
      rx={0.2}
    />
    {isRight && <path class="swap-tick" d="M0.77 0.17L0.82 0.22L0.91 0.12" />}
  </>
);

/** A piece: one kind has a ring, the other a dot, besides its color. */
export const Piece = ({ kind }: { kind: Kind }) => (
  <g class={`swap-piece is-${kind}`}>
    <circle cx={0.5} cy={0.5} r={0.33} />
    <circle
      class="swap-piece__mark"
      cx={0.5}
      cy={0.5}
      r={kind === "a" ? 0.17 : 0.09}
    />
  </g>
);

/** A still board with its pieces, for the goal and the guide. */
export function Picture({
  b,
  s,
  goal,
}: {
  b: Cells;
  s: State;
  /** Ticks what stands as there. */
  goal?: State;
}) {
  return (
    <svg class="swap-picture" viewBox={viewOf(b)} aria-hidden="true">
      <Outline
        b={b}
        draw={(i) => {
          const kind = kindAt(s, i);
          return (
            <>
              <Cell isRight={kind !== null && kind === goal?.[i]} />
              {kind && <Piece kind={kind} />}
            </>
          );
        }}
      />
    </svg>
  );
}
