import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The jump type's signature tile (Home cards, styleguide): a piece about to
// leap over a tile, onto the flag. Not a real level. Eager (entry.ts), so it
// imports nothing heavy.

const JUMP = "var(--accent-jump)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${JUMP} ${part}%, var(${into}))`;
const DARK = mix(25, "--violet-600");

export function JumpArt({ size = 48 }: ArtProps) {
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
        style={{ fill: mix(24, "--surface") }}
      />
      {[4, 18, 32].map((x) => (
        <rect
          key={x}
          x={x}
          y="33"
          width="12"
          height="11"
          rx="3.4"
          style={{ fill: JUMP }}
        />
      ))}
      <path
        d="M12.500 13.500C16.500 5 25 4.500 30 11"
        fill="none"
        stroke-width="2.800"
        stroke-linecap="round"
        stroke-dasharray="0.1 4.900"
        style={{ stroke: DARK }}
      />
      <circle cx="11" cy="24.500" r="7" style={{ fill: DARK }} />
      <path
        d="M34 32V12"
        stroke-width="2.800"
        stroke-linecap="round"
        style={{ stroke: DARK }}
      />
      <path
        d="M34.600 11.500L43.500 16.500L34.600 21.500z"
        stroke-width="1.600"
        stroke-linejoin="round"
        style={{ fill: "var(--sun)", stroke: "var(--sun)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a frog. */
export const jumpMedal: MedalShape = {
  body: (
    <path d="M13.200 28.500A15.500 15.500 0 1 1 40.500 13.800Q48 12.500 55.500 13.800A15.500 15.500 0 1 1 82.800 28.500C90 48 76 72 48 72S6 48 13.200 28.500z" />
  ),
  mark: (
    <>
      <Cut d="M26 16.500V20.500M70 16.500V20.500" width={7} />
      <Cut d="M28 54Q48 66 68 54" width={4.5} />
    </>
  ),
};
