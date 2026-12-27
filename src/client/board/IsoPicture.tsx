import type { ComponentChildren } from "preact";
import {
  type Box,
  extent,
  type Face,
  facesOf,
  HOME_ANGLE,
  orderBoxes,
  type Pivot,
  type Point,
  project,
  seenShare,
  type Turn,
  type Turns,
  turnedView,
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
  /** The bottom's own color, for a camera that goes below. */
  bottom?: string;
  /** Under 1: see-through. */
  opacity?: number;
  /** Taps go through it. */
  ghost?: boolean;
  /** Never lost: behind other boxes its decoration shows faintly through. */
  isKept?: boolean;
  /** It glides to a new place; `room`: how far before it meets the next cell. */
  room?: number;
  /** The stops on its way there, for more than one cell: see `Place`. */
  via?: readonly Spot[] | undefined;
  /** The gliding items that lift it: see `Place`. */
  on?: string | readonly string[] | undefined;
  /** The last steps of its way, up or down, after all others: see `Place`. */
  late?: number | undefined;
  /**
   * Its top is as high as that gliding item is now, never under its own foot:
   * water that rises, a floor that goes up. Its sides show only at the edge of
   * the board, `opacity` is that of its faces, and its decoration counts from
   * its top.
   */
  upTo?: string;
  /**
   * Only with `upTo`: it is water, and covers all that is sunk in its cell. These
   * gliding items it does not cover while they reach up to its top or over it.
   */
  above?: readonly string[];
  /** Only its part under, or over, the height of that gliding item: a post in
   * water is two items. */
  cut?: { at: string; isOver: boolean };
  /** Its top glides to a new height; its decoration counts from there. */
  grows?: boolean;
  /**
   * It turns with all that has the same `id`, about the pivot in the middle of
   * their 3x3 cells. `quarters`: how many it has turned since the start,
   * clockwise from above, never cut down to under four; `box` is where it is
   * after them. A piece that glides hands it in while it stands on such a part.
   */
  turn?: (Pivot & { id: string; quarters: number }) | undefined;
  /** It leans that far (cells, steps) and springs back, once for each `n`. */
  nudge?: (Spot & { n: number }) | undefined;
  /** Called once, with its group, when it comes: hand in a fixed function. */
  onCome?: (el: SVGGElement | null) => void;
  /**
   * Drawn over the faces, in board units. `by`: how far a part that turns is
   * from where it belongs now (degrees), under 0 on its way there.
   */
  deco?: (at: At, by: number) => ComponentChildren;
};

export type Scene = {
  w: number;
  h: number;
  /** The highest point ever drawn, in steps. */
  top: number;
  items: readonly IsoItem[];
  /** The items whose top is marked: where walkers stand or the keys are. */
  mark?: string | readonly string[];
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

/** The clock's name of what turns. */
const turnId = (id: string) => `turn ${id}`;

/** Whether the middle of a box is in the cell of `cell`. */
const isIn = (cell: Box, b: Box) =>
  Math.abs(b.x0 + b.x1 - cell.x0 - cell.x1) < 1 &&
  Math.abs(b.y0 + b.y1 - cell.y0 - cell.y1) < 1;

/** Heights that are sums of parts of a step are equal below it. */
const NEAR = 0.001;

/**
 * Where water is in the order, as if it were flat: its top is over all that is
 * sunk in its cell, but behind what looks out of it there.
 */
function levelOf(water: Box, above: readonly Box[]): Box {
  const sunk = above.filter((b) => b.z0 < water.z1 - NEAR && isIn(water, b));
  const [first] = sunk.sort((a, b) => b.z1 - a.z1);
  const isOut = first && first.z1 > water.z1 - NEAR;
  const z = isOut ? first.z0 : water.z1;
  return { ...water, z0: z, z1: z };
}

/** The clock of a scene, and where its boxes are now. */
export function useBoxes(
  items: readonly IsoItem[],
  tilts?: readonly number[],
  viewStep?: number,
): [Clock, Box[], Turns] {
  const moving: Record<string, Moving> = {};
  for (const { id, box, room, via, on, late, grows, turn } of items) {
    if (turn)
      moving[turnId(turn.id)] = {
        x: turn.quarters,
        y: 0,
        z: 0,
        room: 0,
        isTurn: true,
      };
    if (grows) moving[id] = { x: box.x0, y: box.y0, z: box.z1, room: 0, late };
    else if (room !== undefined)
      moving[id] = {
        x: box.x0,
        y: box.y0,
        z: box.z0,
        room,
        via,
        on,
        late,
        turn: turn && {
          id: turnId(turn.id),
          x: turn.x - (box.x1 - box.x0) / 2,
          y: turn.y - (box.y1 - box.y0) / 2,
        },
      };
  }
  const clock = useIsoClock(moving, tilts, viewStep);
  const turns = items.map(({ id, box, room, turn }): Turn | undefined => {
    if (room !== undefined) {
      const ride = clock.spot(id)?.ride;
      return (
        ride && {
          ...ride,
          x: ride.x + (box.x1 - box.x0) / 2,
          y: ride.y + (box.y1 - box.y0) / 2,
        }
      );
    }
    if (!turn) return undefined;
    const { x, y, quarters } = turn;
    const key = turnId(turn.id);
    const by = 90 * ((clock.spot(key)?.x ?? quarters) - quarters);
    return by ? { id: key, x, y, by } : undefined;
  });
  const whole = items.map(({ id, box: b, upTo, grows }) => {
    if (upTo !== undefined) {
      const top = clock.spot(upTo)?.z ?? b.z1;
      return { ...b, z1: Math.max(b.z0, top) };
    }
    const s = clock.spot(id);
    if (!s) return b;
    if (grows) return { ...b, z1: Math.max(b.z0, s.z) };
    return {
      x0: s.x,
      x1: s.x + b.x1 - b.x0,
      y0: s.y,
      y1: s.y + b.y1 - b.y0,
      z0: s.z,
      z1: s.z + b.z1 - b.z0,
    };
  });
  const boxes = whole.map((b, i) => {
    const { cut } = items[i] as IsoItem;
    const z = cut && clock.spot(cut.at)?.z;
    if (!cut || z === undefined) return b;
    return cut.isOver
      ? { ...b, z0: Math.min(b.z1, Math.max(b.z0, z)) }
      : { ...b, z1: Math.max(b.z0, Math.min(b.z1, z)) };
  });
  return [clock, boxes, turns];
}

/** The faces to draw; of an item with `upTo` see there. */
function facesOn(view: View, item: IsoItem, box: Box): Face[] {
  const faces = facesOf(view, box);
  if (item.upTo === undefined) return item.cut && box.z1 <= box.z0 ? [] : faces;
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
  turns = [],
  mark,
}: Pick<Scene, "items" | "mark"> & {
  view: View;
  boxes: readonly Box[];
  turns?: Turns;
}) {
  const marks = typeof mark === "string" ? [mark] : mark;
  const byId = new Map(items.map(({ id }, i) => [id, boxes[i] as Box]));
  const flat = boxes.map((b, i) => {
    const { above } = items[i] as IsoItem;
    return above
      ? levelOf(
          b,
          above.flatMap((id) => byId.get(id) ?? []),
        )
      : b;
  });
  return (
    <>
      {orderBoxes(view, flat, turns, boxes).map((i) => {
        const item = items[i] as IsoItem;
        const box = boxes[i] as Box;
        const own = turnedView(view, turns[i]);
        const { color, upTo, opacity } = item;
        const isUp = upTo !== undefined;
        const foot = isUp || item.grows ? box.z1 : box.z0;
        const { nudge } = item;
        const [o, to] = nudge
          ? [project(own, 0, 0, 0), project(own, nudge.x, nudge.y, nudge.z)]
          : [];
        return (
          <g
            key={item.id}
            ref={item.onCome}
            class={nudge && (nudge.n % 2 ? "iso__nudge" : "iso__nudge is-even")}
            style={
              o &&
              to && { "--nx": `${to.x - o.x}px`, "--ny": `${to.y - o.y}px` }
            }
            opacity={isUp ? undefined : opacity}
          >
            {color &&
              facesOn(own, item, box).map((f) => (
                <polygon
                  key={f.side}
                  class="iso__face"
                  points={line(f.points)}
                  opacity={isUp ? opacity : undefined}
                  style={{
                    fill:
                      (f.side === "top" && item.top) ||
                      (f.side === "bottom" && item.bottom) ||
                      ink(color, 20 * f.shade),
                    stroke: ink(color, 30),
                  }}
                />
              ))}
            {marks?.includes(item.id) && <Mark view={own} box={box} />}
            {(!isUp || box.z1 > box.z0) &&
              item.deco?.(
                (x, y, z) => project(own, box.x0 + x, box.y0 + y, foot + z),
                turns[i]?.by ?? 0,
              )}
          </g>
        );
      })}
    </>
  );
}

/** Under this share in sight a kept item shows through what hides it. */
const HIDDEN = 0.3;

/** The kept items that are hidden once everything has come to rest. */
export function hiddenOf(view: View, items: readonly IsoItem[]): string[] {
  const kept = items.filter((item) => item.isKept);
  if (!kept.length) return [];
  const walls = items.flatMap(({ color, opacity = 1, box }) =>
    color && opacity === 1 ? [box] : [],
  );
  return kept.flatMap(({ id, box }) =>
    seenShare(view, [box, ...walls], 0, "all") < HIDDEN ? [id] : [],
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
  fit = [],
  back,
  over,
  ...scene
}: Scene & {
  scale: number;
  /** Boxes to leave room for as well, such as those of the steps to come. */
  fit?: readonly Box[];
  /** Drawn behind everything. */
  back?: (view: View) => ComponentChildren;
  /** Drawn in front of everything, at grid points. */
  over?: (at: At, view: View) => ComponentChildren;
}) {
  const [, boxes, turns] = useBoxes(scene.items);
  const view: View = { ...scene, angle: HOME_ANGLE };
  // By where things belong, so that nothing shifts while a piece moves.
  const all = [...scene.items.map((item) => item.box), ...fit].map((box) =>
    extent(view, box),
  );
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
        turns={turns}
        mark={scene.mark}
      />
      {over?.((x, y, z) => project(view, x, y, z), view)}
    </svg>
  );
}
