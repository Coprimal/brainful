import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The link type's signature tile (Home cards, styleguide): a rounded square in
// a soft Color Pairs tint; two pairs of dots, each joined by a line, one
// around the other. Not a real level. Eager (entry.ts), so it imports nothing
// heavy.

const LINES = [
  {
    d: "M11 11V31.5a5.5 5.5 0 0 0 5.5 5.5H37",
    dots: [
      [11, 11],
      [37, 37],
    ],
    ink: "var(--accent-link)",
  },
  {
    d: "M24 11H31.5A5.5 5.5 0 0 1 37 16.5V24H24",
    dots: [
      [24, 11],
      [24, 24],
    ],
    ink: "color-mix(in oklab, var(--accent-link) 48%, var(--surface))",
  },
];

export function LinkArt({ size = 48 }: ArtProps) {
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
          fill: "color-mix(in oklab, var(--accent-link) 13%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.13) translate(-24 -24)">
        {LINES.map(({ d, dots, ink }) => (
          <g key={d} style={{ fill: ink, stroke: ink }}>
            <path
              d={d}
              stroke-width="4"
              stroke-linejoin="round"
              style={{ fill: "none" }}
            />
            {dots.map(([x, y]) => (
              <circle key={`${x},${y}`} cx={x} cy={y} r="4.6" stroke="none" />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}

/** The shape of the type's badges: two dots joined the long way round. */
export const linkMedal: MedalShape = {
  body: (
    <path d="M23 5A13 13 0 0 1 29.5 29.3V51A7 7 0 0 0 36.5 58H59.5A7 7 0 0 0 66.5 51V29.3A13 13 0 1 1 79.5 29.3V51A20 20 0 0 1 59.5 71H36.5A20 20 0 0 1 16.5 51V29.3A13 13 0 0 1 23 5Z" />
  ),
};
