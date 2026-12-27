import { Cut, Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The echo type's signature tile (Home cards, styleguide): a self, and the pale
// one of the round before with its number. Fixed shapes: it is eager
// (entry.ts), so it imports nothing heavy (no Shapes, no CSS).

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-echo) ${part}%, var(--surface))`;
/** The accent is light: only a darker shade of it stands out on a tint. */
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-echo))`;

export function EchoArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(32) }} />
      <circle
        cx="17"
        cy="17"
        r="11"
        stroke-width="2"
        style={{ fill: "var(--surface)", stroke: dark(30) }}
      />
      <path
        d="M11.500 15.500L15 12.500V21"
        fill="none"
        stroke-width="2.800"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: dark(30) }}
      />
      <circle
        cx="30"
        cy="30"
        r="13.500"
        stroke-width="2.500"
        style={{ fill: dark(34), stroke: mix(32) }}
      />
      <g style={{ fill: "var(--surface)" }}>
        <circle cx="27.500" cy="30.500" r="2.300" />
        <circle cx="36" cy="30.500" r="2.300" />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a self, and one behind it. */
export const echoMedal: MedalShape = {
  body: (
    <>
      <circle cx="29" cy="19.500" r="15" />
      <Cut
        d="M56 14.500A27.500 27.500 0 0 1 56 69.500A27.500 27.500 0 0 1 56 14.500Z"
        width={8}
      />
      <circle cx="56" cy="42" r="27" />
    </>
  ),
  mark: (
    <Hole d="M55 48a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM69 48a4 4 0 1 0 8 0a4 4 0 1 0-8 0Z" />
  ),
};
