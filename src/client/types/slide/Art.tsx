import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The slide type's signature tile (Home cards, styleguide): a rounded square
// in a soft Sliding Tiles tint; a 2 x 2 tray where tile 3 slides home into the
// gap. Not a real level. Eager (entry.ts), so it imports nothing heavy.

/** The tray's side and place, and a tile's side and step. */
const TRAY = { x: 5.5, y: 5.5, width: 37, height: 37, rx: 7 };
const S = 15.5;
const [A, B] = [7.7, 24.8];

export function SlideArt({ size = 48 }: ArtProps) {
  const tile = (x: number, y: number, home: boolean) => (
    <rect
      x={x}
      y={y}
      width={S}
      height={S}
      rx="3.6"
      style={{ fill: home ? "var(--accent-slide)" : "var(--board-cell)" }}
    />
  );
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
          fill: "color-mix(in oklab, var(--accent-slide) 15%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.178) translate(-24 -24)">
        <rect
          {...TRAY}
          style={{
            fill: "color-mix(in oklab, var(--accent-slide) 38%, var(--surface))",
          }}
        />
        {tile(A, A, true)}
        {tile(B, A, true)}
        {tile(B - 5, B, false)}
        <g
          fill="none"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          style={{ stroke: "var(--board-cell)" }}
        >
          <path d="M13.6 13.1L16 11.4V19.6" />
          <path d="M29.9 13.4A2.75 2.75 0 0 1 35.1 14.7C35.1 16.4 30 18 30 19.6H35.3" />
          <path
            d="M25 28.5H30L27.4 31.5A2.7 2.7 0 1 1 24.7 35.4"
            style={{ stroke: "var(--accent-slide)" }}
          />
          <path
            d="M15.6 29.6L12.6 32.6L15.6 35.6"
            style={{ stroke: "var(--accent-slide)" }}
          />
        </g>
      </g>
    </svg>
  );
}

/** The shape of the type's badges: three tiles, and the gap a fourth left. */
export const slideMedal: MedalShape = {
  body: (
    <>
      <rect x="13" y="4" width="32" height="31" rx="7" />
      <rect x="51" y="4" width="32" height="31" rx="7" />
      <rect x="13" y="41" width="32" height="31" rx="7" />
      <rect x="51" y="41" width="32" height="31" rx="7" />
    </>
  ),
  mark: (
    <Hole d="M63 47H71A6 6 0 0 1 77 53V60A6 6 0 0 1 71 66H63A6 6 0 0 1 57 60V53A6 6 0 0 1 63 47Z" />
  ),
};
