import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The labyrinth type's signature tile (Home cards, styleguide): a few thin
// walls on paper and the line that winds through them, from a gap at the top
// to one at the bottom. Not a real level. Eager (entry.ts), so it imports
// nothing heavy.

const FIG = "var(--accent-labyrinth)";
/** Four cells across the paper, from X on. */
const X = 2.2;
const S = 10.9;
const at = (n: number) => X + n * S;
const path = (d: string) =>
  d.replace(/[\d.]+/g, (n) => at(Number(n)).toFixed(2));

export function LabyrinthArt({ size = 48 }: ArtProps) {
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
        style={{ fill: `color-mix(in oklab, ${FIG} 15%, var(--surface))` }}
      />
      <rect
        x={X}
        y={X}
        width={4 * S}
        height={4 * S}
        rx="8"
        stroke-width="1.2"
        style={{
          fill: "var(--surface)",
          stroke: "color-mix(in oklab, var(--navy-600) 35%, var(--surface))",
        }}
      />
      <path
        d={path("M0.5 0.5V3.5H1.5V1.5H2.5V0.5H3.5V3.5")}
        fill="none"
        stroke-width="3.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: "var(--sun)" }}
      />
      <path
        d={path("M1 0V3M2 4V2M1 1H2M3 1V4M2 2H2.2")}
        fill="none"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: FIG }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a signpost. */
export const labyrinthMedal: MedalShape = {
  body: (
    <>
      <path d="M17 6H64A5 5 0 0 1 67.700 7.600L83 24.500A4 4 0 0 1 83 29.500L67.700 46.400A5 5 0 0 1 64 48H58V67A5 5 0 0 1 53 72H43A5 5 0 0 1 38 67V48H17A5 5 0 0 1 12 43V11A5 5 0 0 1 17 6Z" />
      <Hole d="M22 22.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 1 0 0 -9z" />
    </>
  ),
};
