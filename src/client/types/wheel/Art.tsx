import { Cut, Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The wheel type's signature tile (Home cards, styleguide): a cross of blocks
// on its round plate, one arm higher than the others, with the button in the
// middle. Fixed shapes: it is eager (entry.ts), so it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-wheel) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-wheel))`;

/** A block on the plate: the middle of its top, and how far down it goes. */
function Block({ x, y, high }: { x: number; y: number; high: number }) {
  return (
    <>
      <path
        d={`M${x - 7} ${y}l7 3.500v${high}l-7 -3.500z`}
        style={{ fill: mix(66) }}
      />
      <path
        d={`M${x + 7} ${y}l-7 3.500v${high}l7 -3.500z`}
        style={{ fill: dark(12) }}
      />
      <path
        d={`M${x} ${y - 3.5}l7 3.500l-7 3.500l-7 -3.500z`}
        style={{ fill: mix(30) }}
      />
    </>
  );
}

export function WheelArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(20) }} />
      <ellipse
        cx="24"
        cy="32.500"
        rx="21.800"
        ry="13"
        style={{ fill: dark(55) }}
      />
      <ellipse cx="24" cy="30" rx="21.800" ry="13" style={{ fill: dark(10) }} />
      <g
        fill="none"
        stroke-width="2.400"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: "var(--surface)" }}
      >
        <path d="M32.500 39A18 10 0 0 1 16.500 39.200M19.700 36.400L16.200 39.100L19.600 41.900" />
        <path d="M33 21.300A18 10 0 0 1 41.800 29.300M38 27.600L41.800 29.700L43.700 25.900" />
      </g>
      <g
        stroke-width="0.7"
        stroke-linejoin="round"
        style={{ stroke: dark(48) }}
      >
        <Block x={17} y={10.5} high={14} />
        <Block x={24} y={22} high={6} />
        <Block x={17} y={25.5} high={6} />
        <Block x={31} y={25.5} high={6} />
      </g>
      <ellipse
        cx="24"
        cy="21.700"
        rx="2.700"
        ry="1.700"
        style={{ fill: dark(60) }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a round plate, its button and two arrows. */
export const wheelMedal: MedalShape = {
  body: <circle cx="48" cy="38" r="32" />,
  mark: (
    <>
      <Cut
        d="M53.8 14.7A24 24 0 0 1 67.2 23.6M69.0 17.0L67.2 23.6L60.6 21.7M42.2 61.3A24 24 0 0 1 28.8 52.4M27.0 59.0L28.8 52.4L35.4 54.3"
        width={4}
      />
      <Hole d="M42 38a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z" />
    </>
  ),
};
