import { Cut, type MedalShape } from "../../badges/Medal";
import { EYE, FOOT, HEAD, MANE } from "../../board/chessmen.ts";
import type { ArtProps } from "../registry.ts";

// The knight type's signature tile (Home cards, styleguide): a rounded square
// in a soft Knight's Tour tint; the chess knight on two squares of its board.
// Not a real level. Eager (entry.ts), so it imports nothing heavy.

const ACCENT = "var(--accent-knight)";

export function KnightArt({ size = 48 }: ArtProps) {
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
          fill: `color-mix(in oklab, ${ACCENT} 13%, var(--surface))`,
        }}
      />
      <path
        d="M24 0H37.5A10.5 10.5 0 0 1 48 10.5V24H24ZM0 24H24V48H10.5A10.5 10.5 0 0 1 0 37.5Z"
        style={{
          fill: `color-mix(in oklab, ${ACCENT} 24%, var(--surface))`,
        }}
      />
      <g transform="translate(3.4 3.2) scale(.42)" style={{ fill: ACCENT }}>
        <path d={HEAD + FOOT} />
        <path
          d={MANE}
          stroke-width="4.5"
          stroke-linecap="round"
          style={{ fill: "none", stroke: "var(--surface)", opacity: 0.5 }}
        />
        <circle {...EYE} style={{ fill: "var(--surface)" }} />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: the chess knight. */
export const knightMedal: MedalShape = {
  body: (
    <path d="M31 57C30.5 47 43 43 44.5 34C40 38 34.5 37 31 40.5C27.5 44 21.5 43.5 19 40C17 37 18 33.5 20.5 31L30 20.5C31 15.5 34 12 38 10.5L39 5C39.5 3.3 41 3.2 42.2 4.3L50 10.3C64 12 73 26 71.5 43C71 48.5 70 53 69 57ZM28 60.5H72A4 4 0 0 1 76 64.5V68A4 4 0 0 1 72 72H28A4 4 0 0 1 24 68V64.5A4 4 0 0 1 28 60.5Z" />
  ),
  mark: <Cut d="M57 20C63 26 65 34 63.5 44" width={3.4} />,
};
