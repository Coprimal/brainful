import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The fence type's signature tile (Home cards, styleguide): a rounded square
// in a soft Loop tint; one closed line runs around some dots of a 3 x 3
// board, and the cell in the middle says 0. Not a real level. Eager (entry.ts), so it
// imports nothing heavy (no Shapes, no CSS).

/** The dots: 4 x 4, S units apart, from (X, X). */
const S = 11.8;
const X = 6.3;
const at = (n: number) => X + n * S;
const DOTS = [0, 1, 2, 3].flatMap((y) => [0, 1, 2, 3].map((x) => ({ x, y })));

export function FenceArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        width="48"
        height="48"
        rx="10.5"
        style={{
          fill: "color-mix(in oklab, var(--accent-fence) 15%, var(--surface))",
        }}
      />
      <rect
        x="2.2"
        y="2.2"
        width="43.6"
        height="43.6"
        rx="8.3"
        style={{ fill: "var(--board-cell)" }}
      />
      {DOTS.map(({ x, y }) => (
        <circle
          key={`${x},${y}`}
          cx={at(x)}
          cy={at(y)}
          r="1.3"
          style={{ fill: "var(--board-line-strong)" }}
        />
      ))}
      <path
        d={`M${at(0)} ${at(0)}h${2 * S}v${S}h${S}v${2 * S}h${-2 * S}v${-S}h${-S}z`}
        fill="none"
        stroke-width="3.4"
        stroke-linejoin="round"
        style={{ stroke: "var(--accent-fence)" }}
      />
      <text
        x={at(1.5)}
        y={at(1.5)}
        text-anchor="middle"
        dominant-baseline="central"
        font-size="9.5"
        font-weight="700"
        style={{ fill: "var(--navy-600)" }}
      >
        0
      </text>
    </svg>
  );
}

/** The shape of the type's badges: a closed line with two bends. */
export const fenceMedal: MedalShape = {
  body: (
    <path
      fill-rule="evenodd"
      d="M20 6H62A6 6 0 0 1 68 12V22H78A6 6 0 0 1 84 28V64A6 6 0 0 1 78 70H34A6 6 0 0 1 28 64V56H18A6 6 0 0 1 12 50V14A8 8 0 0 1 20 6ZM25 19V43H35A6 6 0 0 1 41 49V57H71V35H61A6 6 0 0 1 55 29V19Z"
    />
  ),
};
