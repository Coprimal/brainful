import type { Skin } from "../../board/LayerSolid";

// The stickers of Color Cube, for the board and the guide: six colors, and a
// sign on each but white, so that nobody has to tell them by hue alone. Every
// sign looks the same after a quarter turn.

const dots = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

export const SKIN: Skin = {
  colors: {
    a: "var(--board-solid-blue)",
    b: "var(--board-solid-green)",
    c: "var(--board-solid-violet)",
    d: "var(--board-solid-red)",
    e: "var(--board-cell)",
    f: "var(--board-solid-yellow)",
  },
  tile: "M-.33 -.44h.66a.11 .11 0 0 1 .11 .11v.66a.11 .11 0 0 1 -.11 .11h-.66a.11 .11 0 0 1 -.11 -.11v-.66a.11 .11 0 0 1 .11 -.11z",
  signs: {
    a: <circle class="is-line" r={0.17} />,
    b: (
      <path d="M-.045 -.19h.09v.145h.145v.09h-.145v.145h-.09v-.145h-.145v-.09h.145z" />
    ),
    // Light on the darkest color.
    c: (
      <g fill="color-mix(in oklab, var(--board-cell) 68%, var(--sticker))">
        {dots.map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x * 0.14} cy={y * 0.14} r={0.065} />
        ))}
      </g>
    ),
    d: <circle r={0.13} />,
    e: null,
    f: (
      <rect
        class="is-line"
        x={-0.17}
        y={-0.17}
        width={0.34}
        height={0.34}
        rx={0.03}
      />
    ),
  },
};
