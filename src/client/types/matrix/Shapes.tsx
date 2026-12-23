import type {
  Figure,
  Picture as PictureData,
  Shape,
} from "../../../core/types/matrix-sim.ts";
import "./shapes.css";

// A picture drawn from its properties, in cell units (0..1), for the grid, the
// options and the guide.

type Point = readonly [number, number];

/** Corners around (0, 0), about 1 away from it. */
const CORNERS: Record<Exclude<Shape, "circle">, readonly Point[]> = {
  square: [
    [-0.86, -0.86],
    [0.86, -0.86],
    [0.86, 0.86],
    [-0.86, 0.86],
  ],
  triangle: [
    [0, -0.94],
    [1.02, 0.82],
    [-1.02, 0.82],
  ],
  diamond: [
    [0, -1.1],
    [0.9, 0],
    [0, 1.1],
    [-0.9, 0],
  ],
  star: Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 1.12 : 0.5;
    const a = (i * Math.PI) / 5;
    return [r * Math.sin(a), 0.06 - r * Math.cos(a)] as const;
  }),
  arrow: [
    [0, -1],
    [0.78, -0.18],
    [0.3, -0.18],
    [0.3, 1],
    [-0.3, 1],
    [-0.3, -0.18],
    [-0.78, -0.18],
  ],
};

const pathOf = (points: readonly Point[]): string =>
  `M${points.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join("L")}Z`;

/** What is left of the corners below half their height. */
function lowerHalf(points: readonly Point[]): Point[] {
  const ys = points.map(([, y]) => y);
  const cut = (Math.min(...ys) + Math.max(...ys)) / 2;
  return points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    const kept = p[1] >= cut ? [p] : [];
    if (p[1] >= cut === q[1] >= cut) return kept;
    const part = (cut - p[1]) / (q[1] - p[1]);
    return [...kept, [p[0] + part * (q[0] - p[0]), cut] as const];
  });
}

const CIRCLE = "M-1 0A1 1 0 0 1 1 0A1 1 0 0 1-1 0Z";
const outline = (s: Shape) => (s === "circle" ? CIRCLE : pathOf(CORNERS[s]));
const half = (s: Shape) =>
  s === "circle" ? "M1 0A1 1 0 0 1-1 0Z" : pathOf(lowerHalf(CORNERS[s]));

/** The radius of a figure by size, alone, and beside others. */
const SIZES = [0.13, 0.215, 0.31] as const;
const ALONE = 0.28;
const BESIDE = 0.1;
const SPACE = 0.262;
/** How many figures stand in each row, by their number. */
const ROWS: readonly (readonly number[])[] = [
  [1],
  [2],
  [3],
  [2, 2],
  [2, 1, 2],
  [3, 3],
  [2, 3, 2],
  [3, 2, 3],
  [3, 3, 3],
];

const spotsOf = (count: number): Point[] => {
  const rows = ROWS[count - 1] ?? [];
  return rows.flatMap((n, y) =>
    Array.from(
      { length: n },
      (_, x): Point => [
        0.5 + (x - (n - 1) / 2) * SPACE,
        0.5 + (y - (rows.length - 1) / 2) * SPACE,
      ],
    ),
  );
};

function FigureShape({ p }: { p: Figure }) {
  const many = p.count !== undefined;
  const r = many
    ? BESIDE
    : p.size === undefined
      ? ALONE
      : (SIZES[p.size] ?? ALONE);
  const fill = p.fill ?? 2;
  return (
    <>
      {spotsOf(p.count ?? 1).map(([x, y]) => (
        <g
          key={`${x},${y}`}
          class="matrix-fig"
          transform={`translate(${x.toFixed(4)} ${y.toFixed(4)}) rotate(${45 * (p.turn ?? 0)}) scale(${r})`}
          stroke-width={(many ? 0.022 : 0.03) / r}
        >
          <path class="matrix-fig__in" d={outline(p.shape)} />
          {fill > 0 && (
            <path
              class="matrix-fig__fill"
              d={fill === 1 ? half(p.shape) : outline(p.shape)}
            />
          )}
          <path class="matrix-fig__line" d={outline(p.shape)} />
        </g>
      ))}
    </>
  );
}

function DotsShape({ p }: { p: string }) {
  const n = p.length === 4 ? 2 : 3;
  const space = n === 2 ? 0.34 : 0.26;
  return (
    <>
      {[...p].map((c, i) => (
        <circle
          key={i}
          class={c === "*" ? "matrix-dot is-on" : "matrix-dot"}
          cx={0.5 + ((i % n) - (n - 1) / 2) * space}
          cy={0.5 + (Math.floor(i / n) - (n - 1) / 2) * space}
          r={n === 2 ? 0.115 : 0.088}
        />
      ))}
    </>
  );
}

export const Picture = ({ p }: { p: PictureData }) =>
  typeof p === "string" ? <DotsShape p={p} /> : <FigureShape p={p} />;

/** A picture by itself, as large as its box. */
export const Tile = ({ p }: { p: PictureData }) => (
  <svg class="matrix-tile" viewBox="0 0 1 1" aria-hidden="true">
    <Picture p={p} />
  </svg>
);

/** The place where a picture is missing. */
export const Gap = () => (
  <>
    <rect
      class="matrix-gap"
      x={0.1}
      y={0.1}
      width={0.8}
      height={0.8}
      rx={0.12}
    />
    <text class="matrix-gap__q" x={0.5} y={0.52}>
      ?
    </text>
  </>
);
