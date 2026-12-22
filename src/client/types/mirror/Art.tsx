import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The mirror type's signature tile (Home cards, styleguide): a rounded square
// in a soft Symmetry tint; a stepped piece, its mirror image, and the line
// between them. Not a real level. Eager (entry.ts), so it imports nothing
// heavy.

export function MirrorArt({ size = 48 }: ArtProps) {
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
          fill: "color-mix(in oklab, var(--accent-mirror) 15%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.14) translate(-24 -24)">
        <g stroke-width="3" stroke-linejoin="round">
          <path
            d="M20 13.5V34.5H14V28H8.5V17.5H14V13.5Z"
            style={{
              fill: "var(--accent-mirror)",
              stroke: "var(--accent-mirror)",
            }}
          />
          <path
            d="M28 13.5V34.5H34V28H39.5V17.5H34V13.5Z"
            style={{
              fill: "color-mix(in oklab, var(--accent-mirror) 45%, var(--surface))",
              stroke:
                "color-mix(in oklab, var(--accent-mirror) 45%, var(--surface))",
            }}
          />
        </g>
        <path
          d="M24 6.5V41.5"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-dasharray="4.4 4.35"
          style={{ stroke: "var(--accent-mirror)" }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a butterfly, the same on both sides. */
export const mirrorMedal: MedalShape = {
  body: (
    <path d="M48 20C54 8 66 3 76 5C85 7 87 17 84 26C82 33 77 37 71 39C77 42 80 48 78 55C75 65 64 70 56 65C52 62 49 58 48 53C47 58 44 62 40 65C32 70 21 65 18 55C16 48 19 42 25 39C19 37 14 33 12 26C9 17 11 7 20 5C30 3 42 8 48 20Z" />
  ),
};
