import { useId } from "preact/hooks";
import { HALF } from "./shape.ts";

/** The folds of the left half. */
const FOLDS =
  "M97 50C87 50 80 44 80 34M37 42C46 39 55 44 56 53M20 76C29 67 43 69 47 79 50 88 44 96 35 95M97 84C83 86 70 80 69 69 69 61 75 57 81 60M50 143C45 132 52 121 63 123M97 116C85 111 73 117 73 129M60 103C67 95 79 96 84 104";

/** One wave after the other, 100 wide each, over all that is below them. */
const WAVES = "M-100 0q25-8 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V200H-100Z";

/** What lights up beside the brain once the level is at its height. */
const SPARKS = [
  { at: 12, x: 6, y: 138, r: 8, color: "sky" },
  { at: 28, x: 193, y: 124, r: 12, color: "mint" },
  { at: 45, x: -4, y: 92, r: 13, color: "sun" },
  { at: 60, x: 202, y: 72, r: 8, color: "sky" },
  { at: 75, x: 8, y: 38, r: 9, color: "plum" },
  { at: 90, x: 183, y: 22, r: 14, color: "sun" },
] as const;

/** A star with four points. */
const star = (r: number) =>
  `M0 ${-r}Q0 0 ${r} 0 0 0 0 ${r} 0 0 ${-r} 0 0 0 0 ${-r}Z`;

/** Both halves of a path of the left one. */
const Both = ({ d, class: name }: { d: string; class?: string }) => (
  <>
    <path class={name} d={d} />
    <path class={name} d={d} transform="matrix(-1 0 0 1 200 0)" />
  </>
);

/**
 * A brain filled up to `level` (0 to 100) like a glass. `flow`: how far the
 * waves have run, in wavelengths.
 */
export function Brain({ level, flow = 0 }: { level: number; flow?: number }) {
  const id = useId();
  // Empty at 0 and full at 100, crests and troughs included.
  const y = 164 - 1.61 * level;
  return (
    <svg
      class="iq-brain"
      viewBox="-20 0 240 168"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}g`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="160"
          x2="0"
          y2="8"
        >
          <stop offset="0" stop-color="var(--sky)" />
          <stop offset="0.55" stop-color="var(--violet)" />
          <stop offset="1" stop-color="var(--plum)" />
        </linearGradient>
        <clipPath id={`${id}a`}>
          <path d={WAVES} transform={`translate(${-100 * (flow % 1)} ${y})`} />
        </clipPath>
        <clipPath id={`${id}b`}>
          <path
            d={WAVES}
            transform={`translate(${100 * (flow % 1) - 50} ${y - 3})`}
          />
        </clipPath>
      </defs>
      {SPARKS.map(({ at, x, y, r, color }) => (
        <g key={at} transform={`translate(${x} ${y})`}>
          <path
            class="iq-brain__spark"
            d={star(r)}
            data-on={level >= at || undefined}
            style={{ "--spark": `var(--${color})` }}
          />
        </g>
      ))}
      <Both class="iq-brain__empty" d={HALF} />
      <Both class="iq-brain__fold" d={FOLDS} />
      <g clip-path={`url(#${id}b)`} fill={`url(#${id}g)`} opacity="0.35">
        <Both d={HALF} />
      </g>
      <g clip-path={`url(#${id}a)`} fill={`url(#${id}g)`}>
        <Both d={HALF} />
        <Both class="iq-brain__fold iq-brain__fold--full" d={FOLDS} />
      </g>
    </svg>
  );
}
