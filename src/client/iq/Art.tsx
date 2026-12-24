import type { ArtProps } from "../types/registry";

/** The test's tile, beside those of the puzzle types: scores as a bell curve. */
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
      <path
        d="M7 35C17 35 17 13 24 13S31 35 41 35Z"
        fill="var(--sky-200)"
        stroke="var(--navy)"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      <path
        d="M24 19V35"
        stroke="var(--navy)"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-dasharray="0.1 5"
      />
    </svg>
  );
}
