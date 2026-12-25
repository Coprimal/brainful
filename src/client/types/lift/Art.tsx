import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The lift type's signature tile (Home cards, styleguide): a crate on a plate,
// and the lift it holds up. Fixed shapes: it is eager (entry.ts), so it imports
// nothing heavy.

const mix = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--accent-lift) ${part}%, ${into})`;
const wood = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--sun-600) ${part}%, ${into})`;

/** The three sides of a slab round 0,0, `high` thick: left, right, top. */
const slab = (r: number, high: number) => [
  `M${-r} ${-r / 2}L0 0V${high}L${-r} ${high - r / 2}z`,
  `M${r} ${-r / 2}L0 0V${high}L${r} ${high - r / 2}z`,
  `M0 ${-r}L${r} ${-r / 2}L0 0L${-r} ${-r / 2}z`,
];

function Box(props: {
  x: number;
  y: number;
  r: number;
  high: number;
  tones: readonly string[];
  line: string;
}) {
  const { x, y, r, high, tones, line } = props;
  return (
    <g
      transform={`translate(${x} ${y})`}
      stroke-width="0.6"
      stroke-linejoin="round"
      style={{ stroke: line }}
    >
      {slab(r, high).map((d, i) => (
        <path key={d} d={d} style={{ fill: tones[i] }} />
      ))}
    </g>
  );
}

const SLAB = [mix(100), mix(82, "var(--ink)"), mix(72)];
const POST = [mix(46), mix(60), mix(30)];
const WOOD = [wood(82), wood(80, "var(--ink)"), wood(52)];

export function LiftArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(20) }} />
      <Box x={32} y={21} r={5.5} high={15} tones={POST} line={mix(70)} />
      <Box
        x={32}
        y={18}
        r={13}
        high={4}
        tones={SLAB}
        line={mix(70, "var(--ink)")}
      />
      <path
        d="M32 7.500L38 11.500L32 15.500L26 11.500z"
        fill="var(--surface)"
      />
      <Box
        x={14.5}
        y={40}
        r={11.5}
        high={3}
        tones={SLAB}
        line={mix(70, "var(--ink)")}
      />
      <Box
        x={14.5}
        y={29}
        r={8.5}
        high={8.5}
        tones={WOOD}
        line={wood(60, "var(--ink)")}
      />
    </svg>
  );
}

/** The shape of the type's badges: a platform going up. */
export const liftMedal: MedalShape = {
  body: <path d="M48 4L80 35H61V50H84V71H12V50H35V35H16Z" />,
};
