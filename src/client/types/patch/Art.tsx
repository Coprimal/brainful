import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The patch type's signature tile (Home cards, styleguide): a rounded square
// in a soft Shapes tint; a square with one piece in it and the other on its
// way in. Not a real level. Eager (entry.ts), so it imports nothing heavy.

export function PatchArt({ size = 48 }: ArtProps) {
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
          fill: "color-mix(in oklab, var(--accent-patch) 15%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.18) translate(-24 -23.5)">
        <g stroke-width="3" stroke-linejoin="round">
          <path
            d="M8.5 12.5H34.5V38.5H8.5Z"
            style={{
              fill: "color-mix(in oklab, var(--accent-patch) 38%, var(--surface))",
              stroke:
                "color-mix(in oklab, var(--accent-patch) 38%, var(--surface))",
            }}
          />
          <path
            d="M9.5 13.5H16V26.5H24.5V37.5H9.5Z"
            style={{
              fill: "var(--accent-patch)",
              stroke: "var(--accent-patch)",
            }}
          />
          <path
            d="M23.5 8.5H39.5V32.5H32V20H23.5Z"
            style={{ fill: "var(--board-cell)", stroke: "var(--board-cell)" }}
          />
        </g>
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a piece with two steps. */
export const patchMedal: MedalShape = {
  body: (
    <path d="M19 6H55A7 7 0 0 1 62 13V30H77A7 7 0 0 1 84 37V63A7 7 0 0 1 77 70H41A7 7 0 0 1 34 63V46H19A7 7 0 0 1 12 39V13A7 7 0 0 1 19 6Z" />
  ),
};
