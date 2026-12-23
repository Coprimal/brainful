import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The hanoi type's signature tile (Home cards, styleguide): one peg with its
// three discs, large enough to read at 24 px. Not a real level. Eager
// (entry.ts), so it imports nothing heavy.

const HANOI = "var(--accent-hanoi)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${HANOI} ${part}%, var(${into}))`;

/** The discs: top, width, color. */
const DISCS = [
  [31, 38, HANOI],
  [21.6, 28, "var(--sun)"],
  [12.2, 18, "var(--coral)"],
] as const;

export function HanoiArt({ size = 48 }: ArtProps) {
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
        style={{ fill: mix(18, "--surface") }}
      />
      <path
        d="M24 6V40M6 42.400H42"
        stroke-width="3.2"
        stroke-linecap="round"
        style={{ fill: "none", stroke: mix(40, "--navy-600") }}
      />
      {DISCS.map(([y, w, fill]) => (
        <rect
          key={w}
          x={24 - w / 2}
          y={y}
          width={w}
          height="8.4"
          rx="3.6"
          style={{ fill }}
        />
      ))}
    </svg>
  );
}

/** The shape of the type's badges: an old tower with two curved roofs. */
export const hanoiMedal: MedalShape = {
  body: (
    <path d="M45 7A3 3 0 0 1 51 7V10.500C57 16 66 19.500 78 20.500A3 3 0 0 1 78.500 26.400L73.500 27V46C76 48.500 80 50.500 84.500 51.500A3 3 0 0 1 84.300 57.500L79 58V68A4 4 0 0 1 75 72H55V68.500A7 7 0 0 0 41 68.500V72H21A4 4 0 0 1 17 68V58L11.700 57.500A3 3 0 0 1 11.500 51.500C16 50.500 20 48.500 22.500 46V27L17.500 26.400A3 3 0 0 1 18 20.500C30 19.500 39 16 45 10.500Z" />
  ),
};
