import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The maze type's signature tile (Home cards, styleguide): a rounded square
// in a soft Maze tint holding a 5x5 maze of wall blocks, the walked path
// winding from the top left to a flag, and a tiny key off to the side. Not a
// real level. Static (no animation). Eager (entry.ts), so it imports
// nothing heavy (no Shapes, no CSS).

/** Smallest size (px) that still draws the key's shaft and the flag. */
const MIN_DETAIL_PX = 40;

/** The board: 5 x 5 cells of S units, from (X, X). */
const S = 6.84;
const X = 6.9;
const N = 5;

/** Wall blocks, row by row (`#`); `k` is the key. */
const MAP = [".#...", ".#.#.", "...#.", "k##..", "...#."];
/** The path, cell by cell: down, right, up, right, then down to the flag. */
const WALK = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [2, 1],
  [2, 0],
  [3, 0],
  [4, 0],
  [4, 1],
  [4, 2],
  [4, 3],
  [4, 4],
];

const c = (n: number) => X + (n + 0.5) * S;

export function MazeArt({ size = 48 }: ArtProps) {
  const detail = size >= MIN_DETAIL_PX;
  const walls = MAP.flatMap((row, y) =>
    [...row].flatMap((ch, x) => (ch === "#" ? [[x, y]] : [])),
  );
  const key = MAP.flatMap((row, y) =>
    [...row].flatMap((ch, x) => (ch === "k" ? [[x, y]] : [])),
  )[0] ?? [0, 0];
  const [ex, ey] = WALK[WALK.length - 1] ?? [0, 0];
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
        style={{
          fill: "color-mix(in oklab, var(--accent-maze) 15%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.275) translate(-24 -24)">
        <rect
          x={X}
          y={X}
          width={N * S}
          height={N * S}
          rx="5.5"
          style={{ fill: "var(--board-cell)" }}
        />
        {walls.map(([x = 0, y = 0]) => (
          <rect
            key={`${x},${y}`}
            x={X + x * S + 0.4}
            y={X + y * S + 0.4}
            width={S - 0.8}
            height={S - 0.8}
            rx="1.4"
            style={{ fill: "var(--board-wall)" }}
          />
        ))}
        <polyline
          points={WALK.map(([x = 0, y = 0]) => `${c(x)},${c(y)}`).join(" ")}
          fill="none"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          style={{ stroke: "var(--board-path)" }}
        />
        <circle
          cx={c(0)}
          cy={c(0)}
          r="2.6"
          style={{ fill: "var(--board-path)" }}
        />
        {/* The key: a round bow and, when big enough, a short shaft */}
        <circle
          cx={c(key[0] ?? 0) - (detail ? 1.2 : 0)}
          cy={c(key[1] ?? 0)}
          r={detail ? 1.7 : 2}
          stroke-width="0.6"
          style={{
            fill: "var(--board-key-1)",
            stroke:
              "color-mix(in oklab, var(--board-ink) 38%, var(--board-key-1))",
          }}
        />
        {detail && (
          <path
            d={`M${c(key[0] ?? 0) + 0.5} ${c(key[1] ?? 0)}h2.4m-0.6 0v1.1`}
            fill="none"
            stroke-width="0.8"
            stroke-linecap="round"
            style={{
              stroke:
                "color-mix(in oklab, var(--board-ink) 38%, var(--board-key-1))",
            }}
          />
        )}
        {detail && (
          <path
            d={`M${c(ex) - 1} ${c(ey) + 2.4}v-5.2l3 1.2-3 1.2`}
            fill="none"
            stroke-width="0.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            style={{ stroke: "var(--board-accent)" }}
          />
        )}
        <rect
          x={X}
          y={X}
          width={N * S}
          height={N * S}
          rx="5.5"
          fill="none"
          stroke-width="0.94"
          style={{
            stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
          }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges. */
export const mazeMedal: MedalShape = {
  body: <rect x="13" y="5" width="70" height="66" rx="8" />,
  mark: <Cut d="M28 20H68V56H28V38H49" width={7} />,
};
