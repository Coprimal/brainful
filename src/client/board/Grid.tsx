import type { ComponentChildren, JSX, Ref, SVGAttributes } from "preact";
import { useId } from "preact/hooks";
import { markKeys } from "./keys";
import { type RegionMap, Regions } from "./Regions.tsx";
import { boardSize, CELL_FLOOR, fitWidth } from "./size";
import "./board.css";

export type GridWall = { x: number; y: number; side: "r" | "d" };
export type CellAttrs = SVGAttributes<SVGGElement> & Record<string, unknown>;

type GridProps = {
  w: number;
  h: number;
  /** SVG nodes drawn in cell (x, y), in cell units (0..1). */
  renderCell?: (x: number, y: number) => ComponentChildren;
  /** Extra attributes for each cell group (tabindex, aria-label, data-x, data-y ...). */
  cellProps?: (x: number, y: number) => CellAttrs;
  /** Thick borders wherever adjacent cells differ. */
  regions?: RegionMap;
  /** Tint regions with --board-region-1..9 by id (else the 4 cycling fills). */
  regionTints?: boolean;
  walls?: GridWall[];
  label?: string;
  /** Root element, for hit-testing with getBoundingClientRect. */
  rootRef?: Ref<SVGSVGElement>;
  /** Layers under the cell content (Regions, PathLayer). */
  children?: ComponentChildren;
  /** Drawn last, over the border and past it (not clipped to the board). */
  over?: ComponentChildren;
  /** Room around the grid in cell units; give useBoardPointer the same. */
  pad?: number;
  /** The widest a cell gets, in px (default: boardSize's). */
  cellMax?: number;
  /**
   * In a level it follows the room that the screen leaves (level/fit.ts). False
   * for a grid that only goes with the board.
   */
  fit?: boolean;
  class?: string;
};

const PAD = 0.05; // room for the outer border stroke, in cell units

export function Grid(props: GridProps): JSX.Element {
  const {
    w,
    h,
    renderCell,
    cellProps,
    regions,
    regionTints,
    walls,
    label,
    rootRef,
    children,
    over,
    pad = PAD,
    fit = true,
  } = props;
  const clip = useId();
  const cell = props.cellMax ?? boardSize(w, h, Number.POSITIVE_INFINITY).cell;
  const across = w + 2 * pad;
  const down = h + 2 * pad;
  const px = Math.round(across * cell);
  const xs = Array.from({ length: w }, (_, i) => i);
  const ys = Array.from({ length: h }, (_, i) => i);
  const rid = (x: number, y: number) => regions?.[y]?.[x];

  const borders: JSX.Element[] = [];
  if (regions) {
    for (const y of ys)
      for (const x of xs) {
        if (x < w - 1 && rid(x, y) !== rid(x + 1, y))
          borders.push(
            <line key={`r${x},${y}`} x1={x + 1} y1={y} x2={x + 1} y2={y + 1} />,
          );
        if (y < h - 1 && rid(x, y) !== rid(x, y + 1))
          borders.push(
            <line key={`d${x},${y}`} x1={x} y1={y + 1} x2={x + 1} y2={y + 1} />,
          );
      }
  }

  return (
    <svg
      ref={rootRef}
      class={props.class ? `bf-grid ${props.class}` : "bf-grid"}
      viewBox={`${-pad} ${-pad} ${across} ${down}`}
      style={{
        aspectRatio: `${across} / ${down}`,
        maxWidth: fit ? fitWidth(px, CELL_FLOOR * w, across / down) : `${px}px`,
      }}
      data-fit={fit ? "" : undefined}
      role="application"
      aria-label={label}
      data-cols={w}
      data-rows={h}
      // The focus ring is for keyboard play only: a key marks the board, a
      // press clears it, so a tapped or clicked cell never shows the ring.
      onKeyDown={(e) => markKeys(e.currentTarget, e.key)}
      onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
    >
      <defs>
        <clipPath id={clip}>
          <rect width={w} height={h} rx={0.16} />
        </clipPath>
      </defs>
      <g clip-path={`url(#${clip})`}>
        <rect class="bf-bg" width={w} height={h} />
        {regions && <Regions map={regions} tints={regionTints} />}
        <g class="bf-cells">
          {ys.flatMap((y) =>
            xs.map((x) => (
              <g
                key={`${x},${y}`}
                class="bf-cell"
                transform={`translate(${x} ${y})`}
                {...(cellProps?.(x, y) as object)}
              >
                <rect
                  class="bf-hit"
                  x={0.04}
                  y={0.04}
                  width={0.92}
                  height={0.92}
                />
              </g>
            )),
          )}
        </g>
        <g class="bf-lines">
          {xs.slice(1).map((x) => (
            <line key={`vx${x}`} x1={x} y1={0} x2={x} y2={h} />
          ))}
          {ys.slice(1).map((y) => (
            <line key={`hy${y}`} x1={0} y1={y} x2={w} y2={y} />
          ))}
        </g>
        {borders.length > 0 && <g class="bf-regions-border">{borders}</g>}
        {children}
        {walls && (
          <g class="bf-walls">
            {walls
              .filter(({ x, y, side }) =>
                side === "r" ? x < w - 1 : y < h - 1,
              )
              .map(({ x, y, side }) =>
                side === "r" ? (
                  <line
                    key={`wr${x},${y}`}
                    x1={x + 1}
                    y1={y}
                    x2={x + 1}
                    y2={y + 1}
                  />
                ) : (
                  <line
                    key={`wd${x},${y}`}
                    x1={x}
                    y1={y + 1}
                    x2={x + 1}
                    y2={y + 1}
                  />
                ),
              )}
          </g>
        )}
      </g>
      <rect class="bf-outline" width={w} height={h} rx={0.16} />
      {renderCell && (
        <g class="bf-content">
          {ys.flatMap((y) =>
            xs.map((x) => (
              <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
                {renderCell(x, y)}
              </g>
            )),
          )}
        </g>
      )}
      {over}
    </svg>
  );
}
