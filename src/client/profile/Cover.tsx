// The band on top of the profile: puzzle pieces in the logo's colors.

const SIZE = 48;
const COLUMNS = 19;
const ROWS = 2;
const COLORS = ["coral", "sun", "sky", "mint"];

/** A square with a round tab to the right and one at the bottom. */
const PIECE = "M0 0H48V17.5A8 8 0 1 1 48 30.5V48H30.5A8 8 0 1 1 17.5 48H0Z";

// Last to first: each piece's tabs lie on the two pieces after it.
const PIECES = Array.from({ length: COLUMNS * ROWS }, (_, i) => {
  const x = i % COLUMNS;
  const y = Math.floor(i / COLUMNS);
  return { x, y, color: COLORS[(x + 2 * y) % COLORS.length] };
}).reverse();

export const Cover = () => (
  <svg
    class="cover"
    viewBox={`0 0 ${SIZE * COLUMNS} ${SIZE * ROWS}`}
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
    focusable="false"
  >
    {PIECES.map(({ x, y, color }) => (
      <path
        key={`${x},${y}`}
        class={`cover__${color}`}
        d={PIECE}
        transform={`translate(${x * SIZE} ${y * SIZE})`}
      />
    ))}
  </svg>
);
