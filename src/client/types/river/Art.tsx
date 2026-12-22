import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The river type's signature tile (Home cards, styleguide): a rounded square
// in a soft River Crossing tint; a boat with two in it between two banks. Not
// a real level. Eager (entry.ts), so it imports nothing heavy.

const soft = (share: number) => ({
  fill: `color-mix(in oklab, var(--accent-river) ${share}%, var(--surface))`,
});

export function RiverArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={soft(15)} />
      <path
        d="M10.5 0H37.5A10.5 10.5 0 0 1 48 10.5V11Q42 8 36 11T24 11T12 11T0 11V10.5A10.5 10.5 0 0 1 10.5 0Z"
        style={soft(45)}
      />
      <circle cx="17" cy="23.5" r="5" style={{ fill: "var(--board-cell)" }} />
      <circle cx="31" cy="23.5" r="5" style={{ fill: "var(--accent-river)" }} />
      <path
        d="M7 29H41L36.6 37.4A3 3 0 0 1 34 39H14A3 3 0 0 1 11.4 37.4Z"
        style={{ fill: "var(--accent-river)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a boat under sail. */
export const riverMedal: MedalShape = {
  body: (
    <>
      <path d="M54 6A3 3 0 0 1 59.3 4.6C70 14 78 28 81 45A4 4 0 0 1 77 50H57A3 3 0 0 1 54 47Z" />
      <path d="M49.5 13V47A3 3 0 0 1 46.500 50H21A4 4 0 0 1 17.600 44C24 31 33 19 44.500 10.500A3 3 0 0 1 49.500 13Z" />
      <path d="M15 54.500H81A3 3 0 0 1 83.800 58.700C80 67 73 72 64 72H32C23 72 16 67 12.200 58.700A3 3 0 0 1 15 54.500Z" />
    </>
  ),
};
