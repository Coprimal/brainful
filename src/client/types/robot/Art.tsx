import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The "robot" type's signature tile (Home cards, styleguide): a rounded
// square in a soft Robot tint; a robot's head, its antenna ending in the star
// it goes for. Eager (entry.ts), so it imports nothing heavy.

const HEAD = "color-mix(in oklab, var(--accent-robot) 78%, var(--board-ink))";

export function RobotArt({ size = 48 }: ArtProps) {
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
          fill: "color-mix(in oklab, var(--accent-robot) 22%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.1) translate(-24 -22.4)">
        <g style={{ fill: HEAD }}>
          <rect x="22.8" y="12" width="2.4" height="7" />
          <rect x="6.5" y="24" width="5" height="9" rx="2" />
          <rect x="36.5" y="24" width="5" height="9" rx="2" />
          <rect x="10" y="17.5" width="28" height="23" rx="6" />
        </g>
        <path
          d="M24 4L25.9 7.9L30.2 8.5L27.1 11.5L27.8 15.8L24 13.8L20.2 15.8L20.9 11.5L17.8 8.5L22.1 7.9Z"
          style={{ fill: "var(--board-lit)" }}
        />
        <g style={{ fill: "var(--board-cell)" }}>
          <circle cx="18.2" cy="26.5" r="3.4" />
          <circle cx="29.8" cy="26.5" r="3.4" />
          <rect x="17.5" y="33.3" width="13" height="2.8" rx="1.4" />
        </g>
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a robot's head. */
export const robotMedal: MedalShape = {
  body: (
    <>
      <circle cx="48" cy="10" r="6.5" />
      <rect x="44" y="12" width="8" height="12" />
      <rect x="10" y="32" width="12" height="22" rx="5" />
      <rect x="74" y="32" width="12" height="22" rx="5" />
      <rect x="18" y="20" width="60" height="51" rx="13" />
    </>
  ),
  mark: <Cut d="M35 40V44M61 40V44M37 58H59" width={8} />,
};
