import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The sink type's signature tile (Home cards, styleguide): a pile of cushions
// beside one that has sunk. Fixed shapes: it is eager (entry.ts), so it imports
// nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-sink) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-sink))`;

/** A soft cube of `n` cushions with its dots; the middle of its top at 0,0. */
const Pile = ({ x, y, n }: { x: number; y: number; n: number }) => {
  const high = 7.5 * n;
  const folds = Array.from({ length: n - 1 }, (_, i) => 7.5 * (i + 1));
  return (
    <g
      transform={`translate(${x} ${y})`}
      stroke-width="0.5"
      stroke-linejoin="round"
      style={{ stroke: dark(40) }}
    >
      <path
        d={`M-13 0L0 6V${6 + high}L-13 ${high}z`}
        style={{ fill: mix(92) }}
      />
      <path
        d={`M13 0L0 6V${6 + high}L13 ${high}z`}
        style={{ fill: dark(24) }}
      />
      <path d="M0 -6L13 0L0 6L-13 0z" style={{ fill: mix(52) }} />
      <g fill="none" stroke-width="1.300" style={{ stroke: dark(52) }}>
        {folds.map((f) => (
          <path
            key={f}
            d={`M-13 ${f}Q-6.500 ${f + 5.5} 0 ${f + 6}Q6.500 ${f + 5.5} 13 ${f}`}
          />
        ))}
        <path d="M0 -4L8.700 0L0 4L-8.700 0z" stroke-dasharray="1.900 1.500" />
      </g>
      {(n > 1 ? [-1.3, 1.3] : [0]).map((d) => (
        <ellipse
          key={d}
          cx={d * 2}
          cy={0}
          rx="1.700"
          ry="1"
          stroke="none"
          style={{ fill: dark(58) }}
        />
      ))}
    </g>
  );
};

export function SinkArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(30) }} />
      <Pile x={16} y={13} n={3} />
      <Pile x={32} y={29} n={1} />
      <path
        d="M34 7V20M28.800 15.200L34 20.500L39.200 15.200"
        fill="none"
        stroke-width="3.600"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: "var(--coral)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a cushion, with an arrow down in it. */
export const sinkMedal: MedalShape = {
  body: (
    <path d="M14 8C30 15 66 15 82 8C77 26 77 50 82 70C66 63 30 63 14 70C19 50 19 26 14 8Z" />
  ),
  mark: <Cut d="M43 24V52M31 41L43 53L55 41" width={7} />,
};
