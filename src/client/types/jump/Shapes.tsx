import "./shapes.css";

// The jump board's drawings, in their cell (0..1), shared by the view and the
// guide: what a cell says, the mark of a cell to land on, and the piece.

/** The goal's mark, also on the piece once it is there. */
export const Flag = () => (
  <g class="jump-flag">
    <path class="jump-flag__pole" d="M0.37 0.76V0.25" />
    <path class="jump-flag__cloth" d="M0.37 0.24L0.71 0.39L0.37 0.54z" />
  </g>
);

/** A cell: how far a leap goes from it, or the goal, or nothing where no leap
 * lands (-1); `been`: used before. */
export const Cell = ({ far, been }: { far: number; been?: boolean }) => (
  <>
    {been && <Been />}
    {far === 0 && <Flag />}
    {far > 0 && <Far n={far} />}
  </>
);

const Far = ({ n }: { n: number }) => (
  <text class="jump-far" x={0.5} y={0.66}>
    {n}
  </text>
);

const Tile = ({ class: cls }: { class: string }) => (
  <rect class={cls} x={0.07} y={0.07} width={0.86} height={0.86} rx={0.2} />
);

/** The piece has been here. */
export const Been = () => <Tile class="jump-been" />;

/** The piece can land here. */
export const Way = () => <Tile class="jump-way" />;

/** The piece, with the number of the cell it stands on. */
export const Piece = ({ far, isDead }: { far: number; isDead?: boolean }) => (
  <g class={isDead ? "jump-piece is-dead" : "jump-piece"}>
    <circle cx={0.5} cy={0.5} r={0.36} />
    <g key={far} class="jump-piece__says">
      {far === 0 ? <Flag /> : <Far n={far} />}
    </g>
  </g>
);
