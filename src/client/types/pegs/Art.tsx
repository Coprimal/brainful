import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The pegs type's signature tile (Home cards, styleguide): a small board with
// a peg on its way over its neighbor. Not a real level. Eager (entry.ts), so
// it imports nothing heavy.

const PEGS = "var(--accent-pegs)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${PEGS} ${part}%, var(${into}))`;
const LINE = [10.5, 24, 37.5];

export function PegsArt({ size = 48 }: ArtProps) {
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
        style={{ fill: mix(16, "--surface") }}
      />
      <rect
        x="2.2"
        y="2.2"
        width="43.6"
        height="43.6"
        rx="8.3"
        stroke-width="1.2"
        style={{ fill: mix(9, "--surface"), stroke: mix(38, "--surface") }}
      />
      {LINE.flatMap((cy) =>
        LINE.map((cx) => (
          <circle
            key={`${cx} ${cy}`}
            cx={cx}
            cy={cy}
            r="2.300"
            style={{ fill: mix(40, "--surface") }}
          />
        )),
      )}
      <path
        d="M11 15.500C15 5.500 32.500 5.500 36.700 17M38.600 11.600L37 17.800L31 15.400"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ fill: "none", stroke: "var(--navy-600)" }}
      />
      <circle cx="10.500" cy="24" r="5.900" style={{ fill: PEGS }} />
      <circle cx="24" cy="24" r="5.900" style={{ fill: "var(--sun)" }} />
    </svg>
  );
}

/** The shape of the type's badges: a peg with its grip, seen from the side. */
export const pegsMedal: MedalShape = {
  body: (
    <path d="M30 4H66A4.500 4.500 0 0 1 70.500 8.500V11.500A4.500 4.500 0 0 1 66 16H64.500V27.500C74 30 81 35.500 82.500 43A4 4 0 0 1 78.600 47.800H58.500L51.200 70.300A3.400 3.400 0 0 1 44.800 70.300L37.500 47.800H17.400A4 4 0 0 1 13.500 43C15 35.500 22 30 31.500 27.500V16H30A4.500 4.500 0 0 1 25.500 11.500V8.500A4.500 4.500 0 0 1 30 4Z" />
  ),
};
