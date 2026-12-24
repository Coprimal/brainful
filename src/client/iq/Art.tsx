import type { ArtProps } from "../types/registry";
import { HALF } from "./shape.ts";

/** The test's tile, beside those of the puzzle types: a brain, partly filled. */
export function IqArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" fill="var(--navy-50)" />
      <g
        transform="translate(6 9) scale(0.18)"
        stroke="var(--navy)"
        stroke-width="13"
        stroke-linejoin="round"
      >
        <path d={HALF} fill="var(--sky-200)" />
        <path
          d={HALF}
          fill="var(--surface)"
          transform="matrix(-1 0 0 1 200 0)"
        />
      </g>
    </svg>
  );
}
