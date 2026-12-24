import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The push type's signature tile (Home cards, styleguide): a rounded square
// in a soft Crates tint; the round player leans on a crate, the marked spot
// waits on its other side, over one crate that is home. Not a real level.
// Static. Eager (entry.ts), so it imports nothing heavy (no Shapes, no CSS).

/** Smallest size (px) that still draws the planks, the check and the eyes. */
const MIN_DETAIL_PX = 40;

/** The board: 3 x 3 cells of S units, from (X, X). */
const S = 43.6 / 3;
const X = 2.2;
const at = (x: number, y: number) =>
  `translate(${X + x * S} ${X + y * S}) scale(${S})`;

const edge = (c: string) =>
  `color-mix(in oklab, var(--board-ink) 32%, var(${c}))`;
const soft = (c: string) =>
  `color-mix(in oklab, var(${c}) 62%, var(--board-cell))`;

function Box({
  x,
  y,
  on,
  detail,
}: Record<"x" | "y", number> & Record<"on" | "detail", boolean>) {
  const c = on ? "--board-path-2" : "--board-sym-a";
  return (
    <g transform={at(x, y)} stroke-linecap="round" stroke-linejoin="round">
      <rect
        x="0.1"
        y="0.1"
        width="0.8"
        height="0.8"
        rx="0.14"
        stroke-width="0.07"
        style={{ fill: soft(c), stroke: edge(c) }}
      />
      {detail && (
        <path
          d={
            on
              ? "M0.32 0.52L0.45 0.65L0.69 0.37"
              : "M0.27 0.27H0.73V0.73H0.27ZM0.27 0.73L0.73 0.27"
          }
          fill="none"
          stroke-width={on ? 0.11 : 0.06}
          style={{ stroke: edge(c) }}
        />
      )}
    </g>
  );
}

export function PushArt({ size = 48 }: ArtProps) {
  const detail = size >= MIN_DETAIL_PX;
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
          fill: "color-mix(in oklab, var(--accent-push) 15%, var(--surface))",
        }}
      />
      <rect
        x={X}
        y={X}
        width={3 * S}
        height={3 * S}
        rx="7"
        style={{ fill: "var(--board-cell)" }}
      />
      <path
        d={`M${X} ${X + 7}a7 7 0 0 1 7 -7H${X + 2 * S}V${X + S}H${X}ZM${X + 2 * S} ${X + 2 * S}h${S}v${S - 7}a7 7 0 0 1 -7 7H${X + 2 * S}Z`}
        style={{ fill: "var(--board-wall)" }}
      />
      <g transform={at(2, 1)}>
        <rect
          x="0.18"
          y="0.18"
          width="0.64"
          height="0.64"
          rx="0.14"
          stroke-width="0.08"
          stroke-dasharray="0.16 0.1"
          style={{
            fill: "color-mix(in oklab, var(--board-path-2) 14%, var(--board-cell))",
            stroke: "var(--board-path-2)",
          }}
        />
      </g>
      <Box x={1} y={1} on={false} detail={detail} />
      <Box x={0} y={2} on detail={detail} />
      <g transform={at(0, 1)}>
        <circle
          cx="0.54"
          cy="0.5"
          r="0.36"
          style={{ fill: "var(--board-path)" }}
        />
        {detail && (
          <g style={{ fill: "var(--board-cell)" }}>
            <circle cx="0.54" cy="0.46" r="0.075" />
            <circle cx="0.75" cy="0.46" r="0.075" />
          </g>
        )}
      </g>
      <rect
        x={X}
        y={X}
        width={3 * S}
        height={3 * S}
        rx="7"
        fill="none"
        stroke-width="1.2"
        style={{
          stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
        }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a crate, its frame and two boards. */
export const pushMedal: MedalShape = {
  body: <rect x="14" y="5" width="68" height="66" rx="9" />,
  mark: <Cut d="M27 18H69V58H27ZM27 58L69 18" width={4.5} />,
};
