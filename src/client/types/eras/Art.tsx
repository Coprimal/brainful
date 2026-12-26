import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The eras type's signature tile (Home cards, styleguide): the same spot in two
// times, a sapling then and a tree now. Static. Eager (entry.ts), so it imports
// nothing heavy (no Shapes, no CSS).

const tint = (part: number) =>
  `color-mix(in oklab, var(--accent-eras) ${part}%, var(--surface))`;
const GREEN = "color-mix(in oklab, var(--board-mark-green) 88%, var(--ink))";

export function ErasArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(12) }} />
      <path
        d="M24 0H37.500A10.500 10.500 0 0 1 48 10.500V37.500A10.500 10.500 0 0 1 37.500 48H24Z"
        style={{ fill: tint(34) }}
      />
      <path
        d="M5 38.500H43"
        fill="none"
        stroke-width="2.6"
        stroke-linecap="round"
        style={{ stroke: tint(80) }}
      />
      <path
        d="M12 37.500V29"
        fill="none"
        stroke-width="2"
        stroke-linecap="round"
        style={{ stroke: GREEN }}
      />
      <path
        d="M12 31C7.500 31 6 28 6 25.500C10 25.500 12 27.500 12 31ZM12 29C12 25.500 14 23.500 18 23.500C18 27 16 29 12 29Z"
        style={{ fill: GREEN }}
      />
      <path
        d="M33.700 26H36.300V37.500H33.700Z"
        style={{ fill: "var(--accent-eras)" }}
      />
      <path
        d="M29.500 29.500A5 5 0 0 1 27.500 20.500A5.500 5.500 0 0 1 31 13A5 5 0 0 1 39 13A5.500 5.500 0 0 1 42.500 20.500A5 5 0 0 1 40.500 29.500Z"
        style={{ fill: GREEN }}
      />
    </svg>
  );
}

/**
 * The shape of the type's badges: a broad tree. Its trunk is wide enough for
 * the seam down its middle with the tab to the right of it.
 */
export const erasMedal: MedalShape = {
  body: (
    <>
      <circle cx={48} cy={23.5} r={18} />
      <circle cx={30.5} cy={35.5} r={17} />
      <circle cx={65.5} cy={35.5} r={17} />
      <path d="M32 40H64V50C62 52 61 55 61 59C61 64 62.500 68 66 71H30C33.500 68 35 64 35 59C35 55 34 52 32 50Z" />
    </>
  ),
};
