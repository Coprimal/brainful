import type { JSX } from "preact";

/** Region id per cell, indexed [y][x]. */
export type RegionMap = number[][];

const FILLS = 4;

/** Fills each cell with --board-fill-1..4 by region id (cycles). SVG layer for Grid. */
export function Regions({ map }: { map: RegionMap }): JSX.Element {
  return (
    <g class="bf-regions">
      {map.flatMap((row, y) =>
        row.map((id, x) => (
          <rect
            key={`${x},${y}`}
            class={`bf-fill-${(Math.abs(id) % FILLS) + 1}`}
            x={x}
            y={y}
            width={1}
            height={1}
          />
        )),
      )}
    </g>
  );
}
