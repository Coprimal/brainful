import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The fleet type's signature tile (Home cards, styleguide): a small sea with
// a ship of two, a ship of one and a number between them. Not a real level.
// Eager (entry.ts), so it imports nothing heavy.

const FLEET = "var(--accent-fleet)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${FLEET} ${part}%, var(${into}))`;

export function FleetArt({ size = 48 }: ArtProps) {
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
        style={{ fill: mix(9, "--surface"), stroke: mix(18, "--surface") }}
      />
      <path
        d="M16.700 2.800V45.200M31.300 2.800V45.200M2.800 16.700H45.200M2.800 31.300H45.200"
        stroke-width="1"
        style={{ fill: "none", stroke: mix(22, "--surface") }}
      />
      <rect
        x="4.900"
        y="4.900"
        width="24"
        height="9.400"
        rx="4.700"
        style={{ fill: FLEET }}
      />
      <circle cx="9.600" cy="9.600" r="1.500" style={{ fill: "var(--sun)" }} />
      <circle cx="24" cy="9.600" r="1.500" style={{ fill: "var(--sun)" }} />
      <circle cx="38.400" cy="38.400" r="4.700" style={{ fill: FLEET }} />
      <circle
        cx="38.400"
        cy="38.400"
        r="1.500"
        style={{ fill: "var(--sun)" }}
      />
      <path
        d="M20.900 20.400H27L23.400 23.700A2.700 2.700 0 1 1 20.900 27.300"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ fill: "none", stroke: "var(--navy-600)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a steamship seen from the side. */
export const fleetMedal: MedalShape = {
  body: (
    <path d="M29 8A3 3 0 0 1 32 5H37A3 3 0 0 1 40 8V20H56V8A3 3 0 0 1 59 5H64A3 3 0 0 1 67 8V20H69A4 4 0 0 1 73 24V42L82.500 39.500A3 3 0 0 1 86 43.500L77 66A9 9 0 0 1 68.600 71.500H25A9 9 0 0 1 16.300 65L10.600 46.800A3.700 3.700 0 0 1 14 42H20V24A4 4 0 0 1 24 20H29Z" />
  ),
};
