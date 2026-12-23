import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The sums type's signature tile (Home cards, styleguide): a rounded square in
// a soft Sum Hunt tint; four digits, and two pairs with the same sum outlined,
// one digit in both. Not a real level. Eager (entry.ts), so it imports nothing
// heavy.

const DIGITS = [
  { x: 15.5, y: 15.5, n: 2 },
  { x: 32.5, y: 15.5, n: 4 },
  { x: 15.5, y: 32.5, n: 7 },
  { x: 32.5, y: 32.5, n: 2 },
];

export function SumsArt({ size = 48 }: ArtProps) {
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
          fill: "color-mix(in oklab, var(--accent-sums) 13%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.1) translate(-24 -23.8)">
        <g fill="none" stroke-width="2">
          <rect
            x="24.6"
            y="9.6"
            width="15.8"
            height="30.8"
            rx="5"
            style={{
              stroke:
                "color-mix(in oklab, var(--accent-sums) 45%, var(--surface))",
            }}
          />
          <rect
            x="6.6"
            y="6.6"
            width="34.8"
            height="17.8"
            rx="5"
            style={{ stroke: "var(--accent-sums)" }}
          />
        </g>
        {DIGITS.map(({ x, y, n }) => (
          <text
            key={`${x},${y}`}
            x={x}
            y={y + 0.4}
            text-anchor="middle"
            dominant-baseline="central"
            font-size="12.5"
            font-weight="700"
            style={{ fill: "var(--accent-sums)" }}
          >
            {n}
          </text>
        ))}
      </g>
    </svg>
  );
}

/** The shape of the type's badges: the sign of a sum. */
export const sumsMedal: MedalShape = {
  body: <path d="M17 5H79V22H45L60 38L45 54H79V71H17V56L34 38L17 20Z" />,
};
