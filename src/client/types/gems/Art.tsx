import { useId } from "preact/hooks";
import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The gems type's signature tile (Home cards, styleguide): a rounded square in
// a soft Gems tint holding a 4x4 board of four color regions (the game's
// region tints and thick borders) with three gems. Not a real level. Eager
// (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the gems' girdle line. */
const MIN_FACET_PX = 40;

/** The board: 4 x 4 cells of S units, from (X, X). */
const S = 10.9;
const X = 2.2;
const N = 4;

/** Region letters, row by row. */
const REGIONS = ["AABB", "ACCB", "CCDB", "CDDD"];
/** [column, row] of the gems. */
const GEMS = [
  [1, 0],
  [3, 1],
  [0, 2],
] as const;

/** The gem in cell units (0..1), as in the game. */
const OUTLINE = "M0.35 0.22H0.65L0.81 0.38L0.5 0.78L0.19 0.38Z";
const GIRDLE = "M0.19 0.38H0.81";

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-gems) ${pct}%, var(--surface))`;

const region = (c: number, r: number) => REGIONS[r]?.[c] ?? "";

export function GemsArt({ size = 48 }: ArtProps) {
  const clip = useId();
  const lines = Array.from({ length: N - 1 }, (_, i) => X + (i + 1) * S)
    .map((p) => `M${p} ${X}v${N * S}M${X} ${p}h${N * S}`)
    .join("");
  // Thick borders wherever two neighbors lie in different regions.
  let borders = "";
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      if (c < N - 1 && region(c, r) !== region(c + 1, r))
        borders += `M${X + (c + 1) * S} ${X + r * S}v${S}`;
      if (r < N - 1 && region(c, r) !== region(c, r + 1))
        borders += `M${X + c * S} ${X + (r + 1) * S}h${S}`;
    }
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clip}>
          <rect x={X} y={X} width={N * S} height={N * S} rx="7" />
        </clipPath>
      </defs>
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(16) }} />
      <g clip-path={`url(#${clip})`}>
        {REGIONS.flatMap((row, r) =>
          [...row].map((ch, c) => (
            <rect
              key={`${c},${r}`}
              x={X + c * S}
              y={X + r * S}
              width={S}
              height={S}
              style={{
                fill: `var(--board-region-${ch.charCodeAt(0) - 64})`,
              }}
            />
          )),
        )}
        <path
          d={lines}
          stroke-width="0.5"
          style={{ stroke: "var(--board-line)" }}
        />
        <path
          d={borders}
          stroke-width="1"
          stroke-linecap="round"
          style={{ stroke: "var(--navy-600)" }}
        />
      </g>
      <rect
        x={X}
        y={X}
        width={N * S}
        height={N * S}
        rx="7"
        fill="none"
        stroke-width="1.2"
        style={{
          stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
        }}
      />
      {GEMS.map(([c, r]) => (
        <g
          key={`${c},${r}`}
          transform={`translate(${X + c * S} ${X + r * S}) scale(${S})`}
        >
          <path d={OUTLINE} style={{ fill: "var(--board-gem)" }} />
          {size >= MIN_FACET_PX && (
            <path
              d={GIRDLE}
              fill="none"
              stroke-width="0.05"
              style={{
                stroke:
                  "color-mix(in oklab, var(--board-cell) 48%, var(--board-gem))",
              }}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

/** The shape of the type's badges. */
export const gemsMedal: MedalShape = {
  body: (
    <>
      <path d="M28 7H68L86 29L48 72L10 29Z" />
      <Cut d="M8 28H88M33 28L41 6M63 28L55 6" />
    </>
  ),
};
