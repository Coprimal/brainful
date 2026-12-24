import type { ComponentChildren } from "preact";
import {
  type Box,
  extent,
  type Face,
  facesOf,
  HOME_ANGLE,
  orderBoxes,
  type Point,
  project,
  UNIT,
  type View,
} from "../../core/iso.ts";
import { type Clock, type Moving, type Spot, useIsoClock } from "./isoTurn";
import "./iso.css";

// How boxes are drawn: ordered, shaded and gliding to their places. IsoBoard
// plays on it; the guides show it as a picture, so nothing here has texts.

/** A point of a decoration, from its box's corner nearest to 0 (cells, steps). */
export type At = (x: number, y: number, z: number) => Point;

export type IsoItem = {
  id: string;
  box: Box;
  /** A --board-* color; without one only the decoration is drawn. */
  color?: string;
  /** The top's own color. */
  top?: string;
  /** Under 1: see-through. */
  opacity?: number;
  /** Taps go through it. */
  ghost?: boolean;
  /** It glides to a new place; `room`: how far before it meets the next cell. */
  room?: number;
  /** The stops on its way there, for more than one cell: see `Place`. */
  via?: readonly Spot[] | undefined;
  /** The gliding item that lifts it: see `Place`. */
  on?: string | undefined;
  /**
   * Its top is as high as that gliding item is now, never under its own foot:
   * water that rises, a floor that goes up. Its sides show only at the edge of
   * the board, `opacity` is that of its faces, and its decoration counts from
   * its top.
   */
  upTo?: string;
  /** Called once, with its group, when it comes: hand in a fixed function. */
  onCome?: (el: SVGGElement | null) => void;
  /** Drawn over the faces, in board units. */
  deco?: (at: At) => ComponentChildren;
};

export type Scene = {
  w: number;
  h: number;
  /** The highest point ever drawn, in steps. */
  top: number;
  items: readonly IsoItem[];
  /** The item whose top is marked: where a walker stands or the keys are. */
  mark?: string;
};

/** A color with some ink in it: a darker side, a line. */
export const ink = (color: string, share: number) =>
  `color-mix(in oklab, var(--board-ink) ${Math.round(share)}%, ${color})`;

const line = (points: readonly Point[]) =>
  points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/** The marked top: a soft tint, and a bracket round each of its corners. */
function Mark({ view, box }: { view: View; box: Box }) {
  /** A point `u`, `v` of the way over the top. */
  const on = (u: number, v: number) =>
    line([
      project(
        view,
        box.x0 + (box.x1 - box.x0) * u,
        box.y0 + (box.y1 - box.y0) * v,
        box.z1,
      ),
    ]);
  const IN = 0.13;
  const bend = 0.13;
  const arm = 0.23;
  const corners = [
    [IN, IN, 1, 1],
    [1 - IN, IN, -1, 1],
    [1 - IN, 1 - IN, -1, -1],
    [IN, 1 - IN, 1, -1],
  ] as const;
  return (
    <g class="iso__mark">
      <path
        class="iso__tint"
        d={`M${on(0, 0)}L${on(1, 0)}L${on(1, 1)}L${on(0, 1)}z`}
      />
      {corners.map(([u, v, du, dv]) => (
        <path
          key={`${du}${dv}`}
          class="iso__bracket"
          d={`M${on(u + du * arm, v)}L${on(u + du * bend, v)}Q${on(u, v)} ${on(u, v + dv * bend)}L${on(u, v + dv * arm)}`}
        />
      ))}
    </g>
  );
}

/** The clock of a scene, and where its boxes are now. */
export function useBoxes(items: readonly IsoItem[]): [Clock, Box[]] {
  const moving: Record<string, Moving> = {};
  for (const { id, box, room, via, on } of items)
    if (room !== undefined)
      moving[id] = { x: box.x0, y: box.y0, z: box.z0, room, via, on };
  const clock = useIsoClock(moving);
  const boxes = items.map(({ id, box: b, upTo }) => {
    if (upTo !== undefined) {
      const top = clock.spot(upTo)?.z ?? b.z1;
      return { ...b, z1: Math.max(b.z0, top) };
    }
    const s = clock.spot(id);
    if (!s) return b;
    return {
      x0: s.x,
      x1: s.x + b.x1 - b.x0,
      y0: s.y,
      y1: s.y + b.y1 - b.y0,
      z0: s.z,
      z1: s.z + b.z1 - b.z0,
    };
  });
  return [clock, boxes];
}

/** The faces to draw; of an item with `upTo` see there. */
function facesOn(view: View, item: IsoItem, box: Box): Face[] {
  const faces = facesOf(view, box);
  if (item.upTo === undefined) return faces;
  if (box.z1 <= box.z0) return [];
  // The sides that look at the viewer: `facesOf` takes the same ones.
  const isRight = Math.sin((view.angle * Math.PI) / 180) > 0;
  const isFront = Math.cos((view.angle * Math.PI) / 180) > 0;
  return faces.filter(
    ({ side }) =>
      side === "top" ||
      (side === "x"
        ? isRight
          ? box.x1 === view.w
          : box.x0 === 0
        : isFront
          ? box.y1 === view.h
          : box.y0 === 0),
  );
}

/** The items from back to front, each with its faces and its decoration. */
export function Drawing({
  view,
  items,
  boxes,
  mark,
}: Pick<Scene, "items" | "mark"> & { view: View; boxes: readonly Box[] }) {
  return (
    <>
      {orderBoxes(view, boxes).map((i) => {
        const item = items[i] as IsoItem;
        const box = boxes[i] as Box;
        const { color, upTo, opacity } = item;
        const isUp = upTo !== undefined;
        const foot = isUp ? box.z1 : box.z0;
        return (
          <g
            key={item.id}
            ref={item.onCome}
            opacity={isUp ? undefined : opacity}
          >
            {color &&
              facesOn(view, item, box).map((f) => (
                <polygon
                  key={f.side}
                  class="iso__face"
                  points={line(f.points)}
                  opacity={isUp ? opacity : undefined}
                  style={{
                    fill:
                      f.side === "top"
                        ? (item.top ?? color)
                        : ink(color, 20 * f.shade),
                    stroke: ink(color, 30),
                  }}
                />
              ))}
            {item.id === mark && <Mark view={view} box={box} />}
            {(!isUp || box.z1 > box.z0) &&
              item.deco?.((x, y, z) =>
                project(view, box.x0 + x, box.y0 + y, foot + z),
              )}
          </g>
        );
      })}
    </>
  );
}

/** How high a flat circle is drawn, as a share of its width. */
export function roundness(at: At): number {
  const [o, x, y] = [at(0, 0, 0), at(1, 0, 0), at(0, 1, 0)];
  return Math.hypot(x.y - o.y, y.y - o.y) / UNIT;
}

/** Room for the lines round a picture, in board units. */
const PAD = 2;

/**
 * A scene to look at, for the guides: no input, seen as at the start of a
 * game, cut to what is on it. `scale`: px to a board unit.
 */
export function IsoPicture({
  scale,
  back,
  over,
  ...scene
}: Scene & {
  scale: number;
  /** Drawn behind everything. */
  back?: (view: View) => ComponentChildren;
  /** Drawn in front of everything, at grid points. */
  over?: (at: At, view: View) => ComponentChildren;
}) {
  const [, boxes] = useBoxes(scene.items);
  const view: View = { ...scene, angle: HOME_ANGLE };
  // By where things belong, so that nothing shifts while a piece moves.
  const all = scene.items.map((item) => extent(view, item.box));
  const left = Math.min(...all.map((e) => e.left)) - PAD;
  const top = Math.min(...all.map((e) => e.top)) - PAD;
  const width = Math.max(...all.map((e) => e.right)) + PAD - left;
  const height = Math.max(...all.map((e) => e.bottom)) + PAD - top;
  return (
    <svg
      class="iso__picture"
      viewBox={`${line([{ x: left, y: top }])} ${line([{ x: width, y: height }])}`}
      style={{ width: `${Math.round(width * scale)}px` }}
      aria-hidden="true"
      focusable="false"
    >
      {back?.(view)}
      <Drawing
        view={view}
        items={scene.items}
        boxes={boxes}
        mark={scene.mark}
      />
      {over?.((x, y, z) => project(view, x, y, z), view)}
    </svg>
  );
}
