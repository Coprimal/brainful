import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The "answer" type's signature tile (Home cards, styleguide): a rounded
// square in a soft Mystery Number tint; a circle plus a square, and the box
// that asks. Not a real level. Eager (entry.ts), so it imports nothing heavy.

const ACCENT = "var(--accent-answer)";
const soft = (share: number) => ({
  fill: `color-mix(in oklab, ${ACCENT} ${share}%, var(--surface))`,
});

export function AnswerArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={soft(15)} />
      <g transform="translate(24 24) scale(1.18) translate(-23.8 -24.75)">
        <circle cx="13" cy="14.5" r="6" style={{ fill: ACCENT }} />
        <rect x="29.5" y="9" width="11" height="11" rx="2" style={soft(45)} />
        <rect
          x="10"
          y="26.5"
          width="28"
          height="14.5"
          rx="3.5"
          style={{ fill: "var(--board-cell)" }}
        />
        <g
          fill="none"
          stroke-width="2.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          style={{ stroke: ACCENT }}
        >
          <path d="M24.2 11.5V17.5M21.2 14.5H27.2" />
          <path d="M21.3 31.6A2.8 2.8 0 1 1 25.4 34Q24 34.700 24 35.600M24 38.400V38.450" />
        </g>
      </g>
    </svg>
  );
}

/** The shape of the type's badges: one bold question mark. */
export const answerMedal: MedalShape = {
  body: (
    <>
      <path d="M24 26C24 12 34 5 48 5S73 13 73 26C73 41 57 40 57 52A3 3 0 0 1 54 55H42A3 3 0 0 1 39 52C39 34 54 35 54 27C54 23 52 21.500 48 21.500S42 24 42 27A3 3 0 0 1 39 30H27A3 3 0 0 1 24 27Z" />
      <circle cx="48" cy="67" r="7.500" />
    </>
  ),
};
