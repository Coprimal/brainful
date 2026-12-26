import type { Skin } from "../../board/LayerSolid";

// The stickers of Color Pyramid, for the board and the guide: four colors, and
// a sign on each but yellow, so that nobody has to tell them by hue alone.
// Every sign looks the same after a third of a turn.

const DOTS = [0, 120, 240].map((degrees) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return { x: 0.13 * Math.cos(a), y: 0.13 * Math.sin(a) };
});

export const SKIN: Skin = {
  colors: {
    a: "var(--board-solid-yellow)",
    b: "var(--board-solid-blue)",
    c: "var(--board-solid-red)",
    d: "var(--board-solid-green)",
  },
  // A triangle with round corners.
  tile: "M-.062-.342Q0-.45 .062-.342L.327 .117Q.39 .225 .265 .225L-.265 .225Q-.39 .225-.327 .117z",
  signs: {
    a: null,
    b: <circle class="is-line" r={0.12} />,
    c: <circle r={0.095} />,
    d: DOTS.map(({ x, y }) => <circle key={x} cx={x} cy={y} r={0.055} />),
  },
};
