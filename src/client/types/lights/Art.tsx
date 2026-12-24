import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The lights type's signature tile (Home cards, styleguide): a rounded square
// in a soft Lanterns tint holding a 3x3 board of paper lanterns, a few lit in
// warm light, the others dark. Not a real level (no level's start or picture).
// Static (no animation). Eager (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the lanterns' glow and ribs. */
const MIN_DETAIL_PX = 40;

/** The board: 3 x 3 cells of S units, from (X, X). */
const S = 43.6 / 3;
const X = 2.2;
const N = 3;

/** Lit lanterns, row by row. */
const LIT = ["*.*", "..*", "**."];

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-lights) ${pct}%, var(--surface))`;
const ink = (pct: number, over: string) =>
  `color-mix(in oklab, var(--board-ink) ${pct}%, ${over})`;

export function LightsArt({ size = 48 }: ArtProps) {
  const detail = size >= MIN_DETAIL_PX;
  const lines = Array.from({ length: N - 1 }, (_, i) => X + (i + 1) * S)
    .map((p) => `M${p} ${X}v${N * S}M${X} ${p}h${N * S}`)
    .join("");
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(16) }} />
      <rect
        x={X}
        y={X}
        width={N * S}
        height={N * S}
        rx="7"
        style={{ fill: "var(--board-cell)" }}
      />
      <path
        d={lines}
        stroke-width="0.5"
        style={{ stroke: "var(--board-line)" }}
      />
      {LIT.flatMap((row, r) =>
        [...row].map((ch, c) => {
          const on = ch === "*";
          const body = on ? "var(--board-lit)" : ink(9, "var(--board-cell)");
          return (
            <g
              key={`${c},${r}`}
              transform={`translate(${X + c * S} ${X + r * S}) scale(${S})`}
            >
              {on && detail && (
                <circle
                  cx="0.5"
                  cy="0.51"
                  r="0.42"
                  style={{ fill: "var(--board-lit-glow)" }}
                />
              )}
              <rect
                x="0.27"
                y="0.27"
                width="0.46"
                height="0.48"
                rx="0.19"
                stroke-width="0.04"
                style={{
                  fill: body,
                  stroke: ink(
                    on ? 18 : 30,
                    on ? "var(--board-lit)" : "var(--board-cell)",
                  ),
                }}
              />
              {detail && (
                <path
                  d="M0.5 0.28V0.74"
                  stroke-width="0.03"
                  style={{ stroke: ink(22, body) }}
                />
              )}
              <rect
                x="0.41"
                y="0.2"
                width="0.18"
                height="0.08"
                rx="0.03"
                style={{ fill: ink(55, "var(--board-cell)") }}
              />
              <rect
                x="0.41"
                y="0.74"
                width="0.18"
                height="0.07"
                rx="0.03"
                style={{ fill: ink(55, "var(--board-cell)") }}
              />
            </g>
          );
        }),
      )}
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
    </svg>
  );
}

/** The shape of the type's badges. */
export const lightsMedal: MedalShape = {
  body: (
    <>
      <ellipse cx="48" cy="38" rx="34" ry="25" />
      <rect x="35" y="5" width="26" height="8" rx="2" />
      <rect x="35" y="63" width="26" height="8" rx="2" />
      <Cut d="M34 14C25 28 25 48 34 62M62 14C71 28 71 48 62 62" />
    </>
  ),
};
