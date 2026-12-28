import type { RefObject } from "preact";
import { useRef } from "preact/hooks";
import { BASE, cellBox, project, type View } from "../../../core/iso.ts";
import {
  type Board,
  type Heights,
  shadowsOf,
} from "../../../core/types/shadow-sim.ts";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import type { IsoItem } from "../../board/IsoPicture";
import { useIsoPointer } from "../../board/isoInput";
import { cellAt } from "../../board/pointer";
import { prefersStill } from "../../help/script.ts";
import { GAP, type Wall, wallsAt } from "./logic.ts";
import "./shapes.css";

// What a Shadows board is drawn with, for the view and the guide: the floor and
// its cubes, and the two walls behind them with shadows and outlines.

/** Cells along a side of the picture: the walls stand GAP away. */
export const roomOf = (n: number) => n + 2 * GAP;
/** A little wall shows over the highest outline. */
const RIM = 0.25;
export const topOf = (board: Board) => board.top + RIM;

const groundId = (cell: number) => `cell ${cell}`;
const cubeId = (cell: number, z: number) => `cube ${cell} ${z}`;

/** The cell of an item, for a tap; -1 for the floor round the cells. */
export function cellOf(id: string): number {
  const cell = id.split(" ")[1];
  return cell === undefined ? -1 : Number(cell);
}

/** The top of a tower, or the empty floor. */
export function topItem(heights: Heights, cell: number): string {
  const h = heights[cell] ?? 0;
  return h > 0 ? cubeId(cell, h - 1) : groundId(cell);
}

/**
 * A cube that comes drops in. Not in CSS: a turn draws the cubes in another
 * order, and where the browser has no `moveBefore` they would all drop again.
 */
const dropIn = (el: SVGGElement | null) => {
  if (!el || prefersStill()) return;
  el.animate([{ opacity: 0, transform: "translateY(-14px)" }, {}], {
    duration: 160,
    easing: "cubic-bezier(0.23, 1, 0.32, 1)",
  });
};

/** A cell of the floor with `h` cubes on it. */
export const towerAt = (
  cell: number,
  x: number,
  y: number,
  h: number,
): IsoItem[] => [
  {
    id: groundId(cell),
    box: cellBox(x, y, 0, 0),
    color: "var(--shadow-cell)",
  },
  ...Array.from({ length: h }, (_, z) => ({
    id: cubeId(cell, z),
    onCome: dropIn,
    box: cellBox(x, y, z, z + 1),
    color: "var(--shadow-cube)",
  })),
];

/** The floor, its cells and the cubes on them. */
export function itemsOf(n: number, heights: Heights): IsoItem[] {
  const far = roomOf(n);
  return [
    {
      id: "floor",
      box: { x0: 0, x1: far, y0: 0, y1: far, z0: -BASE, z1: 0 },
      color: "var(--shadow-floor)",
    },
    ...heights.flatMap((h, cell) =>
      towerAt(cell, GAP + (cell % n), GAP + Math.floor(cell / n), h),
    ),
  ];
}

/** Nothing to see: they make a picture large enough for the two walls. */
export function wallRoom(board: Board): IsoItem[] {
  const far = roomOf(board.n);
  const z = { z0: 0, z1: topOf(board) };
  return [
    { id: "wall x", box: { x0: 0, x1: 0, y0: 0, y1: far, ...z } },
    { id: "wall y", box: { x0: 0, x1: far, y0: 0, y1: 0, ...z } },
  ];
}

type PlanProps = {
  w: number;
  h: number;
  /** Cubes at a place of the plan; 0: the floor stays empty there. */
  cubes: (x: number, y: number) => number;
  /** The widest a cell gets, in px. */
  cellMax: number;
  isMarked?: (x: number, y: number) => boolean;
  onTap?: (x: number, y: number) => void;
  onBack?: (x: number, y: number) => void;
};

/** The building from above, with how high each tower is. */
export function Plan(props: PlanProps) {
  const { w, h, cubes, cellMax, isMarked, onTap, onBack } = props;
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const at = (press: PlanProps["onTap"]) =>
    press &&
    ((id: string, kind: string) => {
      tick(kind);
      press(Number(id) % w, Math.floor(Number(id) / w));
    });
  useIsoPointer(rootRef, {
    enabled: onTap !== undefined,
    pick: (x, y) => {
      const r = rootRef.current?.getBoundingClientRect();
      const c = r && cellAt(r, { x, y }, w, h);
      return c ? String(c.y * w + c.x) : null;
    },
    onTap: at(onTap),
    onBack: at(onBack),
  });
  return (
    <div class="shadow-plan" aria-hidden="true">
      <Grid
        rootRef={rootRef}
        w={w}
        h={h}
        cellMax={cellMax}
        fit={false}
        cellProps={(x, y) => ({
          "data-tower": cubes(x, y) > 0 ? "" : undefined,
          "data-hl": isMarked?.(x, y) ? "sel" : undefined,
        })}
        renderCell={(x, y) =>
          cubes(x, y) > 0 && (
            <text
              class="shadow-plan__h"
              x={0.5}
              y={0.53}
              text-anchor="middle"
              dominant-baseline="central"
              font-size={0.46}
            >
              {cubes(x, y)}
            </text>
          )
        }
      />
    </div>
  );
}

type Pt = readonly [x: number, y: number, z: number];

function pathOf(view: View, points: readonly Pt[], close = false): string {
  const text = points.map((q) => {
    const p = project(view, ...q);
    return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  });
  return `M${text.join("L")}${close ? "Z" : ""}`;
}

type SceneProps = { board: Board; heights: Heights; view: View };

const wantsOf = (board: Board, wall: Wall) => board[wall.of];

/** The walls with what the building throws on them; drawn behind it. */
export function Walls({ board, heights, view }: SceneProps) {
  const { n } = board;
  const shadows = shadowsOf(n, heights);
  const cells = Array.from({ length: n }, (_, i) => i);
  const levels = Array.from({ length: board.top }, (_, z) => z);
  return (
    <>
      {wallsAt(n, view.angle).map((wall) => {
        const { of, point } = wall;
        const rect = (i0: number, i1: number, z0: number, z1: number) =>
          pathOf(
            view,
            [point(i0, z0), point(i1, z0), point(i1, z1), point(i0, z1)],
            true,
          );
        const wants = wantsOf(board, wall);
        return (
          <g key={of} class="shadow-wall">
            <path
              class={`shadow-wall__face is-${of}`}
              d={rect(-GAP, n + GAP, 0, board.top + RIM)}
            />
            {cells.flatMap((i) =>
              levels.map((z) => {
                const isDark = z < (shadows[of][i] ?? 0);
                const isOver = z >= (wants[i] ?? 0);
                return (
                  <path
                    key={`${i} ${z}`}
                    class={isOver ? "shadow-spot is-over" : "shadow-spot"}
                    data-on={isDark ? "" : undefined}
                    d={rect(i, i + 1, z, z + 1)}
                  />
                );
              }),
            )}
            <path
              class="shadow-wall__lines"
              d={levels
                .slice(1)
                .map((z) => pathOf(view, [point(0, z), point(n, z)]))
                .concat(
                  cells
                    .slice(1)
                    .map((i) =>
                      pathOf(view, [point(i, 0), point(i, board.top)]),
                    ),
                )
                .join("")}
            />
          </g>
        );
      })}
    </>
  );
}

/** The outlines the shadows have to fill; drawn over everything. */
export function Outlines({ board, heights, view }: SceneProps) {
  const { n } = board;
  const shadows = shadowsOf(n, heights);
  return (
    <>
      {wallsAt(n, view.angle).map((wall) => {
        const wants = wantsOf(board, wall);
        const isRight = wants.every((v, i) => v === shadows[wall.of][i]);
        const points = wants.flatMap((v, i) => [
          wall.point(i, v),
          wall.point(i + 1, v),
        ]);
        return (
          <path
            key={wall.of}
            class={isRight ? "shadow-line is-right" : "shadow-line"}
            d={pathOf(
              view,
              [wall.point(0, 0), ...points, wall.point(n, 0)],
              true,
            )}
          />
        );
      })}
    </>
  );
}
