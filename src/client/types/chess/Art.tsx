import { Cut, type MedalShape } from "../../badges/Medal";
import { KING, KING_LINES } from "../../board/chessmen.ts";
import type { ArtProps } from "../registry.ts";

// The chess type's signature tile (Home cards, styleguide): a king that
// falls over, on the squares of its board. Not a real level. Eager (entry.ts),
// so it imports nothing heavy.

const ACCENT = "var(--accent-chess)";
const mix = (part: number) =>
  `color-mix(in oklab, ${ACCENT} ${part}%, var(--surface))`;

export function ChessArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(11) }} />
      <path
        d="M0 32H16V48H10.500A10.500 10.500 0 0 1 0 37.500ZM32 32H48V37.500A10.500 10.500 0 0 1 37.500 48H32ZM16 16H32V32H16ZM0 10.500A10.500 10.500 0 0 1 10.500 0H16V16H0ZM32 0H37.500A10.500 10.500 0 0 1 48 10.500V16H32Z"
        style={{ fill: mix(22) }}
      />
      <path
        d="M8 17.500C10.500 11.500 15 7.500 20.500 5.500M13.500 20C15 16.500 17.500 14 20.500 12.500"
        stroke-width="2.6"
        stroke-linecap="round"
        style={{ fill: "none", stroke: "var(--sun)" }}
      />
      <g
        transform="translate(23.300 .300) rotate(33) scale(.4)"
        style={{ fill: ACCENT }}
      >
        <path d={KING} />
        <path
          d={KING_LINES}
          stroke-width="5"
          stroke-linecap="round"
          style={{ fill: "none", stroke: "var(--surface)", opacity: 0.6 }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: the chess king. */
export const chessMedal: MedalShape = {
  body: (
    <path d="M42 1H54V5.500H60.500V14.500H54V19C57 20.500 58.500 24 58.500 27C64 22.500 74 22 79.500 29C86 37.500 80 47 71 55C70.500 57 70.500 58 71 60H72A4 4 0 0 1 76 64V68A4 4 0 0 1 72 72H24A4 4 0 0 1 20 68V64A4 4 0 0 1 24 60H25C25.500 58 25.500 57 25 55C16 47 10 37.500 16.500 29C22 22 32 22.500 38 27C37.500 24 39 20.500 42 19V14.500H35.500V5.500H42Z" />
  ),
  mark: <Cut d="M29 55.500C41 52 55 52 67 55.500" width={3.4} />,
};
