import { Cut, Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The recall type's signature tile (Home cards, styleguide): three squares of
// a dark grid lit one after the other, the last one brightest: the accent is too
// light to show on white squares. Not a real level.
// Eager (entry.ts), so it imports nothing heavy.

const RECALL = "var(--accent-recall)";
/** The squares: 3 x 3 of S units, STEP apart, from X. */
const S = 12;
const STEP = 14.1;
const X = 3.9;
/** How bright each square is, in percent, row by row. */
const LIT = [50, 0, 0, 0, 75, 0, 0, 0, 100];

export function RecallArt({ size = 48 }: ArtProps) {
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
        style={{ fill: `color-mix(in oklab, ${RECALL} 24%, var(--surface))` }}
      />
      {LIT.map((pct, i) => (
        <rect
          key={i}
          x={X + (i % 3) * STEP}
          y={X + Math.floor(i / 3) * STEP}
          width={S}
          height={S}
          rx="3.4"
          style={{
            fill: `color-mix(in oklab, ${RECALL} ${pct}%, var(--navy-600))`,
          }}
        />
      ))}
    </svg>
  );
}

/** The shape of the type's badges: an elephant, which never forgets. */
export const recallMedal: MedalShape = {
  body: (
    <>
      <path d="M12 32A20 20 0 0 1 32 12H64A20 20 0 0 1 84 32V61A5 5 0 0 1 74 61V48H67V67A4 4 0 0 1 63 71H57A4 4 0 0 1 53 67V50H30V67A4 4 0 0 1 26 71H16A4 4 0 0 1 12 67z" />
      <Cut d="M58 17C46 22 47 45 58 45C66 45 68 36 65 27" />
      <Hole d="M74 24.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0 -7z" />
    </>
  ),
};
