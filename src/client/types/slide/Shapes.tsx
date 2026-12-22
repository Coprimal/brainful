import type { ComponentChildren } from "preact";
import "./shapes.css";

// The sliding tiles board's pieces, for the view and the guide, in cell units
// (a cell spans 0..1). A tile on its own cell is tinted; its number says the
// same, so nothing rests on colour alone.

/** Puts its children on cell `i` of a board `w` wide; moves glide there. */
export function At({
  i,
  w,
  children,
}: {
  i: number;
  w: number;
  children: ComponentChildren;
}) {
  return (
    <g
      class="slide-at"
      style={{ transform: `translate(${i % w}px, ${Math.floor(i / w)}px)` }}
    >
      {children}
    </g>
  );
}

/** What the tiles slide on, over the whole board. */
export const Tray = ({ w, h }: { w: number; h: number }) => (
  <rect class="slide-tray" width={w} height={h} />
);

/** Tile `n`; `home` when it is on its own cell, or (the guide) once tap
 * `after` of the demo has landed. */
export function Tile({
  n,
  home,
  after,
}: {
  n: number;
  home: boolean;
  after?: number;
}) {
  const box = { x: 0.05, y: 0.05, width: 0.9, height: 0.9, rx: 0.15 };
  return (
    <g class="slide-tile">
      <rect class="slide-tile__box" {...box} />
      <rect
        class={home ? "slide-tile__home is-on" : "slide-tile__home"}
        data-after={after}
        {...box}
      />
      <text
        x={0.5}
        y={0.5}
        dy="0.355em"
        text-anchor="middle"
        font-size={n > 9 ? 0.42 : 0.48}
      >
        {n}
      </text>
    </g>
  );
}
