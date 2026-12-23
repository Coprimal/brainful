import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The cards type's signature tile (Home cards, styleguide): a rounded square
// in a soft Four Cards tint; three cards held like a hand, the front one with
// a shape. Not a real level. Eager (entry.ts), so it imports nothing heavy.

const ACCENT = "var(--accent-cards)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${ACCENT} ${part}%, var(${into}))`;
/** The cards from the back to the front: the turn, and the fill. */
const HAND = [
  { turn: -24, fill: ACCENT },
  { turn: 0, fill: mix(62, "--surface") },
  { turn: 24, fill: "var(--surface)" },
] as const;

export function CardsArt({ size = 48 }: ArtProps) {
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
      {/* The whole hand, kept off the tile's edges */}
      <g transform="translate(4 3.7) scale(0.835)">
        {HAND.map(({ turn, fill }) => (
          <g key={turn} transform={`rotate(${turn} 24 46)`}>
            <rect
              x="14"
              y="7.5"
              width="20"
              height="29"
              rx="3.8"
              stroke-width="1.2"
              style={{ fill, stroke: mix(70, "--ink") }}
            />
          </g>
        ))}
        <g transform="rotate(24 24 46)">
          <circle cx="24" cy="22" r="5.6" style={{ fill: mix(80, "--ink") }} />
        </g>
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a spade, as on a playing card. */
export const cardsMedal: MedalShape = {
  body: (
    <path d="M48 4C58 19 83 28 83 46C83 57 75 63.5 66.5 63.5C61 63.5 56 61 53 57C53.5 63 56 68 61 72H35C40 68 42.5 63 43 57C40 61 35 63.5 29.5 63.5C21 63.5 13 57 13 46C13 28 38 19 48 4Z" />
  ),
};
