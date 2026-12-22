import { useId } from "preact/hooks";
import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The trail type's signature tile (Home cards, styleguide): a rounded square in
// a soft Trail tint with a thick snake through an implied 3x3 grid, coloured
// like the game's path, a "1" disc at the start and the pen-tip dot at the end.
// Not a real level. Eager (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the "1". */
const MIN_DIGIT_PX = 40;

export function TrailArt({ size = 48 }: ArtProps) {
  const grad = useId();
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={grad}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="12"
          x2="0"
          y2="36"
        >
          <stop offset="0" style={{ stopColor: "var(--board-path)" }} />
          <stop offset="1" style={{ stopColor: "var(--board-path-2)" }} />
        </linearGradient>
      </defs>
      <rect
        width="48"
        height="48"
        rx="10.5"
        style={{
          fill: "color-mix(in oklab, var(--accent-trail) 14%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.08) translate(-23.5 -23.5)">
        <path
          d="M12 12H36V24H12V36H36"
          fill="none"
          stroke-width="7"
          stroke-linecap="round"
          stroke-linejoin="round"
          style={{ stroke: `url(#${grad})` }}
        />
        <circle cx="12" cy="12" r="7" style={{ fill: "var(--navy-600)" }} />
        {size >= MIN_DIGIT_PX && (
          <text
            x="12"
            y="12.4"
            text-anchor="middle"
            dominant-baseline="central"
            font-size="9.5"
            font-weight="700"
            style={{ fill: "var(--surface)" }}
          >
            1
          </text>
        )}
        <circle
          cx="36"
          cy="36"
          r="3.4"
          stroke-width="2"
          style={{ fill: "var(--surface)", stroke: "var(--board-path-2)" }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges. */
export const trailMedal: MedalShape = {
  body: <path d="M48 4L80 21V55L48 72L16 55V21Z" stroke-width="8" />,
  mark: (
    <>
      <Cut
        d="M34 23H54C66 23 66 38 54 38H42C30 38 30 53 42 53H62"
        width={6.5}
      />
      <Cut d="M34 23H34.1M62 53H62.1" width={11} />
    </>
  ),
};
