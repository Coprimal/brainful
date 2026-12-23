import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The roll type's signature tile (Home cards, styleguide): a die seen from a
// corner, 1, 2 and 3 pips on its faces. Static. Eager (entry.ts), so it
// imports nothing heavy (no Shapes, no CSS).

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-roll) ${part}%, var(--surface))`;

/** A face: its two sides from the corner in the middle, and its pips. */
const FACES = [
  { a: [-16.5, -9.5], b: [16.5, -9.5], fill: 22, pips: [[0.5, 0.5]] },
  {
    a: [-16.5, -9.5],
    b: [0, 19],
    fill: 58,
    pips: [
      [0.3, 0.3],
      [0.7, 0.7],
    ],
  },
  {
    a: [16.5, -9.5],
    b: [0, 19],
    fill: 80,
    pips: [
      [0.24, 0.24],
      [0.5, 0.5],
      [0.76, 0.76],
    ],
  },
] as const;

export function RollArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(12) }} />
      {FACES.map(({ a, b, fill, pips }) => (
        <g
          key={fill}
          transform={`matrix(${a[0]} ${a[1]} ${b[0]} ${b[1]} 24 24)`}
        >
          <rect
            x="0.03"
            y="0.03"
            width="0.94"
            height="0.94"
            rx="0.13"
            style={{ fill: mix(fill) }}
          />
          {pips.map(([x, y]) => (
            <circle
              key={x}
              cx={x}
              cy={y}
              r={pips.length === 1 ? 0.15 : 0.11}
              style={{ fill: fill < 50 ? mix(85) : "var(--surface)" }}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

const pip = (x: number, y: number) =>
  `M${x - 3} ${y}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z`;

/** The shape of the type's badges: a tilted die with four pips. */
export const rollMedal: MedalShape = {
  body: (
    <rect
      x="17"
      y="7"
      width="62"
      height="62"
      rx="15"
      transform="rotate(9 48 38)"
    />
  ),
  mark: (
    <g transform="rotate(9 48 38)">
      <Hole
        d={[18, 58].flatMap((y) => [28, 68].map((x) => pip(x, y))).join("")}
      />
    </g>
  ),
};
