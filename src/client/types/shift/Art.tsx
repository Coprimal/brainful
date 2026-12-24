import { useId } from "preact/hooks";
import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The shift type's signature tile (Home cards, styleguide): a board whose
// middle row is on its way. Not a real level. Eager (entry.ts), so it imports
// nothing heavy.

const SHIFT = "var(--accent-shift)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${SHIFT} ${part}%, var(${into}))`;
const DARK = mix(85, "--surface");
const SOFT = mix(35, "--surface");
const SUN = "var(--sun)";

/** Tiles by row, `x` of the first; the middle row runs over both sides. */
const ROWS = [
  { y: 5.2, x: 5.2, fills: [DARK, SOFT, DARK] },
  { y: 18, x: -1.2, fills: [SUN, SUN, DARK, SUN] },
  { y: 30.8, x: 5.2, fills: [DARK, SOFT, DARK] },
];

export function ShiftArt({ size = 48 }: ArtProps) {
  const clip = useId();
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
      <clipPath id={clip}>
        <rect x="2.8" y="2.8" width="42.4" height="42.4" rx="7.4" />
      </clipPath>
      <rect
        x="2.2"
        y="2.2"
        width="43.6"
        height="43.6"
        rx="8"
        stroke-width="1.2"
        style={{
          fill: "var(--surface)",
          stroke: mix(16, "--surface"),
        }}
      />
      <g clip-path={`url(#${clip})`}>
        {ROWS.map(({ y, x, fills }) =>
          fills.map((fill, k) => (
            <rect
              key={`${y}-${x + k}`}
              x={x + k * 12.8}
              y={y}
              width="12"
              height="12"
              rx="2.6"
              style={{ fill }}
            />
          )),
        )}
      </g>
    </svg>
  );
}

/** The shape of the type's badges: three rows, the middle one pushed on. */
export const shiftMedal: MedalShape = {
  body: (
    <path d="M17 5H63A5 5 0 0 1 68 10V25H73A5 5 0 0 1 76.500 26.500L85.500 35A4.200 4.200 0 0 1 85.500 41L76.500 49.500A5 5 0 0 1 73 51H68V66A5 5 0 0 1 63 71H17A5 5 0 0 1 12 66V51H23V25H12V10A5 5 0 0 1 17 5Z" />
  ),
};
