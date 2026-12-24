import { useId } from "preact/hooks";
import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The balance type's signature tile (Home cards, styleguide): a rounded square
// in a soft Balance tint holding a 4x4 board with a few circles and squares in
// the game's two symbol colors and one "=" mark. Not a real level. Eager
// (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the mark. */
const MIN_MARK_PX = 40;

/** The board: 4 x 4 cells of S units, from (X, X). */
const S = 10.9;
const X = 2.2;
const N = 4;
/** Half a symbol: 58% of a cell across. */
const H = S * 0.29;

/** [column, row, symbol]: 0 circle, 1 square. */
const SYMS = [
  [0, 0, 0],
  [1, 0, 1],
  [0, 1, 1],
  [3, 1, 1],
  [2, 2, 0],
  [3, 2, 1],
  [1, 3, 0],
] as const;

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-balance) ${pct}%, var(--surface))`;

export function BalanceArt({ size = 48 }: ArtProps) {
  const clip = useId();
  const lines = Array.from({ length: N - 1 }, (_, i) => X + (i + 1) * S)
    .map((p) => `M${p} ${X}v${N * S}M${X} ${p}h${N * S}`)
    .join("");
  // The "=" sits on the edge between (3, 1) and (3, 2).
  const mx = X + 3.5 * S;
  const my = X + 2 * S;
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
        <rect
          x={X}
          y={X}
          width={N * S}
          height={N * S}
          style={{ fill: "var(--surface)" }}
        />
        <path d={lines} stroke-width="0.8" style={{ stroke: tint(45) }} />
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
      {SYMS.map(([c, r, v]) => {
        const cx = X + (c + 0.5) * S;
        const cy = X + (r + 0.5) * S;
        return v === 0 ? (
          <circle
            key={`${c},${r}`}
            cx={cx}
            cy={cy}
            r={H}
            style={{ fill: "var(--board-sym-a)" }}
          />
        ) : (
          <rect
            key={`${c},${r}`}
            x={cx - H}
            y={cy - H}
            width={2 * H}
            height={2 * H}
            rx="1"
            style={{ fill: "var(--board-sym-b)" }}
          />
        );
      })}
      {size >= MIN_MARK_PX && (
        <g>
          <circle cx={mx} cy={my} r="2.2" style={{ fill: "var(--surface)" }} />
          <path
            d={`M${mx - 1.1} ${my - 0.6}h2.2M${mx - 1.1} ${my + 0.6}h2.2`}
            stroke-width="0.8"
            stroke-linecap="round"
            style={{ stroke: "var(--navy-600)" }}
          />
        </g>
      )}
    </svg>
  );
}

/** The shape of the type's badges. */
export const balanceMedal: MedalShape = {
  body: (
    <>
      <circle cx="35" cy="28" r="23" />
      <Hole d="M46 34H88V76H46Z" />
      <rect x="52" y="42" width="32" height="29" rx="6" />
    </>
  ),
};
