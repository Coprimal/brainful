import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The sequence type's signature tile (Home cards, styleguide): the columns 1,
// 2 and 3, each higher than the one before, and the empty one that comes next.
// Not a real level. Eager (entry.ts), so it imports nothing heavy.

const PINK = "var(--accent-sequence)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${PINK} ${part}%, var(${into}))`;
const W = 9.4;
const FOOT = 44;

export function SequenceArt({ size = 48 }: ArtProps) {
  const column = (x: number, high: number) => (
    <rect
      x={x}
      y={FOOT - high}
      width={W}
      height={high}
      rx="2.8"
      style={{ fill: PINK }}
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
        style={{ fill: mix(16, "--surface") }}
      />
      {column(4, 13)}
      {column(14.2, 22)}
      {column(24.4, 31)}
      <rect
        x={35.3}
        y={4.7}
        width={W - 1.4}
        height={38.6}
        rx="2.400"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-dasharray="2.900 2.750"
        style={{ fill: "var(--surface)", stroke: PINK }}
      />
      <g
        fill="none"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: "var(--surface)" }}
      >
        <path d="M7.500 35.900L9.100 34.700V40.800" />
        <path d="M17.100 36.200A1.900 1.900 0 0 1 20.800 36.700C20.800 38.200 17.100 39.300 17.100 40.800H20.900" />
        <path d="M27.200 34.700H31L29 36.900A1.950 1.950 0 1 1 27 39.900" />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a mushroom with three dots. */
export const sequenceMedal: MedalShape = {
  body: (
    <>
      <path d="M12 40C12 18 28 4 48 4C68 4 84 18 84 40A7 7 0 0 1 77 47H60C60 56 64 61 64 67A5 5 0 0 1 59 72H37A5 5 0 0 1 32 67C32 61 36 56 36 47H19A7 7 0 0 1 12 40Z" />
      <Hole d="M27 19a5 5 0 1 0 0 10a5 5 0 1 0 0 -10z" />
      <Hole d="M70 21a5.500 5.500 0 1 0 0 11a5.500 5.500 0 1 0 0 -11z" />
      <Hole d="M63 9.500a3 3 0 1 0 0 6a3 3 0 1 0 0 -6z" />
    </>
  ),
};
