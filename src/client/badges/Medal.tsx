import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import "./badges.css";

// A badge's picture, made like the logo: one shape cut into four puzzle pieces
// on a navy base. The base holds the goal's number, if there is one.

/** The seams meet here; a shape fills about 12 to 84 across, 4 to 72 down. */
const CX = 48;
const CY = 38;

/** A point `x`, `y` from the center, after `k` quarter turns clockwise. */
function at(k: number, x: number, y: number): string {
  const turns = [
    [x, y],
    [-y, x],
    [-x, -y],
    [y, -x],
  ];
  const [dx, dy] = turns[k % 4] ?? [x, y];
  return `${CX + dx} ${CY + dy}`;
}

/** From the center up, with a round tab to the left; turned `k` times. */
const seam = (k: number) =>
  `L${at(k, 0, -12.8)}A6 6 0 1 1 ${at(k, 0, -21.2)}L${at(k, 0, -48)}`;
/** The same seam, from its end back to the center. */
const back = (k: number) =>
  `L${at(k, 0, -48)}L${at(k, 0, -21.2)}A6 6 0 1 0 ${at(k, 0, -12.8)}L${CX} ${CY}`;

const SEAMS = [0, 1, 2, 3].map((k) => `M${CX} ${CY}${seam(k)}`).join("");
/** In the order they light up: the logo's blue piece is the last one in. */
const PIECES = (
  [
    ["coral", 3],
    ["yellow", 2],
    ["green", 1],
    ["blue", 0],
  ] as const
).map(([color, k]) => ({
  color,
  d: `M${CX} ${CY}${seam(k)}L${at(k, 48, -48)}${back(k + 1)}Z`,
}));

export type MedalShape = {
  /** Drawn white in a mask; `Cut` and `Hole` take parts out of it. */
  body: ComponentChildren;
  /** A sign inside the body, of `Cut` and `Hole`; the seams keep off it. */
  mark?: ComponentChildren;
};

/** Lines cut out of a shape. */
export const Cut = ({ d, width = 3.5 }: { d: string; width?: number }) => (
  <path class="medal__cut" d={d} stroke-width={width} />
);
/** An area cut out of a shape. */
export const Hole = ({ d }: { d: string }) => (
  <path class="medal__hole" d={d} />
);

/** The gradients of every medal on the page; render it once beside them. */
export function MedalColors() {
  return (
    <svg class="medal__defs" width="0" height="0" aria-hidden="true">
      <defs>
        {["coral", "yellow", "green", "blue", "navy", "off"].map((color) => (
          <linearGradient
            key={color}
            id={`medal-${color}`}
            class={`medal__${color}`}
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <stop offset="0.1" />
            <stop offset="0.9" />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

/** Where each piece comes from when the medal is put together. */
const FROM = [
  { "--x": "-30px", "--y": "-24px", "--turn": "-24deg" },
  { "--x": "-30px", "--y": "24px", "--turn": "20deg" },
  { "--x": "30px", "--y": "24px", "--turn": "-20deg" },
  { "--x": "30px", "--y": "-24px", "--turn": "24deg" },
];

/**
 * `share` (0 to 1) of the pieces are in color, all four only at 1. With
 * `assemble` they come together one by one (party.css).
 */
export function Medal({
  shape,
  share,
  number,
  assemble,
}: {
  shape: MedalShape;
  share: number;
  number?: number;
  assemble?: boolean;
}) {
  const mask = useId();
  const lit = Math.floor(Math.min(share, 1) * PIECES.length);
  const done = share >= 1;
  return (
    <svg
      class={assemble ? "medal medal--assemble" : "medal"}
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
    >
      <mask
        id={mask}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="96"
        height="96"
      >
        <g class="medal__shape">{shape.body}</g>
        <Cut d={SEAMS} width={2.4} />
        {shape.mark && (
          <>
            <g class="medal__halo">{shape.mark}</g>
            {shape.mark}
          </>
        )}
      </mask>
      {assemble ? (
        // Each piece has its own mask, which moves with it.
        PIECES.map(({ color, d }, i) => (
          <g key={color} class="medal__piece" style={{ "--k": i, ...FROM[i] }}>
            <path d={d} fill={`url(#medal-${color})`} mask={`url(#${mask})`} />
          </g>
        ))
      ) : (
        <g mask={`url(#${mask})`}>
          {PIECES.map(({ color, d }, i) => (
            <path
              key={color}
              d={d}
              fill={`url(#medal-${i < lit ? color : "off"})`}
            />
          ))}
        </g>
      )}
      <rect
        class="medal__base"
        x="29"
        y="78"
        width="38"
        height="15"
        rx="7.5"
        fill={`url(#medal-${done ? "navy" : "off"})`}
      />
      {number !== undefined && (
        <text
          class="medal__number"
          x="48"
          y="89.4"
          data-off={!done || undefined}
        >
          {number}
        </text>
      )}
    </svg>
  );
}
