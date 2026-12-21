import type { JSX } from "preact";

/** Region id per cell, indexed [y][x]. */
export type RegionMap = number[][];

const FILLS = 4;
/** Ids with their own tint (--board-region-1..9) when `tints` is on. */
const TINTS = 9;

/**
 * Fills each cell by region id: --board-fill-1..4 (cycles), or with `tints`
 * --board-region-1..9 (id 1..9, each its own hue; id 0 or less stays
 * unfilled). SVG layer for Grid.
 */
export function Regions({
  map,
  tints = false,
}: {
  map: RegionMap;
  tints?: boolean;
}): JSX.Element {
  const fill = (id: number) =>
    tints
      ? `bf-region-${((Math.max(1, Math.abs(id)) - 1) % TINTS) + 1}`
      : `bf-fill-${(Math.abs(id) % FILLS) + 1}`;
  return (
    <g class="bf-regions">
      {map.flatMap((row, y) =>
        row.map((id, x) =>
          tints && id <= 0 ? null : (
            <rect
              key={`${x},${y}`}
              class={fill(id)}
              x={x}
              y={y}
              width={1}
              height={1}
            />
          ),
        ),
      )}
    </g>
  );
}
