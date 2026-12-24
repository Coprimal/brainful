import type { ComponentChildren, RefObject } from "preact";
import { useRef } from "preact/hooks";
import {
  type Box,
  type Dir,
  facesOf,
  orderBoxes,
  type Point,
  pickBox,
  project,
  screenDir,
  type View,
  viewSize,
} from "../../core/iso.ts";
import { addMessages, useT } from "../i18n";
import { Button } from "../ui/Button";
import { tick } from "./haptic";
import { useIsoPointer } from "./isoInput";
import { type Clock, type Moving, useIsoClock } from "./isoTurn";
import { BOARD_MAX } from "./size";
import { DELTA, dirOfKey } from "./steps";
import "./board.css";
import "./iso.css";

// A board of boxes seen from a corner: it orders and shades them, turns by
// quarters, and tells taps, steps and keys to the type that shows it.

addMessages({
  en: {
    "iso.left": "Turn left (Q)",
    "iso.right": "Turn right (E)",
    "iso.board": "{name} Q and E turn the board.",
  },
  vi: {
    "iso.left": "Xoay trái (Q)",
    "iso.right": "Xoay phải (E)",
    "iso.board": "{name} Phím Q và E để xoay bàn.",
  },
});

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
  /** Drawn over the faces, in board units. */
  deco?: (at: At) => ComponentChildren;
};

type Props = {
  w: number;
  h: number;
  /** The highest point ever drawn, in steps. */
  top: number;
  items: readonly IsoItem[];
  /** The board's label for screen readers, with its keys (not Q and E). */
  name: string;
  /** What changed, for screen readers. */
  say?: string;
  /** Only turning is left. */
  review?: boolean;
  /** The item whose top is marked: where a walker stands or the keys are. */
  mark?: string;
  onTap?: (id: string) => void;
  /** An arrow, W, A, S, D (`isRepeat`: held down) or a swipe, on the grid. */
  onStep?: (dir: Dir, isRepeat: boolean) => void;
  /** Any other key. */
  onKey?: (e: KeyboardEvent) => void;
};

const ink = (color: string, share: number) =>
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

/** The two buttons that turn a 3D board, under it. */
export function TurnButtons({ turn }: Pick<Clock, "turn">) {
  const t = useT();
  return (
    <div class="iso__turn">
      <Button
        variant="icon"
        class="btn--secondary"
        icon="turnLeft"
        label={t("iso.left")}
        data-tip={t("iso.left")}
        onClick={() => turn(1)}
      />
      <Button
        variant="icon"
        class="btn--secondary"
        icon="turnRight"
        label={t("iso.right")}
        data-tip={t("iso.right")}
        onClick={() => turn(-1)}
      />
    </div>
  );
}

export function IsoBoard(props: Props) {
  const { w, h, top, items, review, mark } = props;
  const t = useT();
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const moving: Record<string, Moving> = {};
  for (const { id, box, room } of items)
    if (room !== undefined)
      moving[id] = { x: box.x0, y: box.y0, z: box.z0, room };
  const clock = useIsoClock(moving);

  const view: View = { w, h, top, angle: clock.angle };
  const size = viewSize(view, BOARD_MAX);
  const boxes = items.map(({ id, box: b }) => {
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

  const goal = { ...view, angle: clock.goal };
  const pick = (x: number, y: number) => {
    const r = rootRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return null;
    const scale = size.width / r.width;
    const solid = items.flatMap((item, i) => (item.ghost ? [] : [i]));
    const hit = pickBox(
      view,
      solid.map((i) => boxes[i] as Box),
      { x: size.x + (x - r.left) * scale, y: size.y + (y - r.top) * scale },
    );
    return (hit && items[solid[hit.box] ?? -1]?.id) ?? null;
  };
  const { onTap, onStep } = props;
  useIsoPointer(rootRef, {
    enabled: !review,
    view: goal,
    pick,
    onTap:
      onTap &&
      ((id, kind) => {
        tick(kind);
        onTap(id);
      }),
    onSwipe:
      onStep &&
      ((dir, kind) => {
        tick(kind);
        onStep(dir, false);
      }),
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    rootRef.current?.setAttribute("data-kbd", "");
    const key = e.key.toLowerCase();
    if (key === "q" || key === "e") {
      e.preventDefault();
      if (!e.repeat) clock.turn(key === "q" ? 1 : -1);
      return;
    }
    if (review) return;
    const arrow = onStep && dirOfKey(e.key);
    if (!arrow) {
      props.onKey?.(e);
      return;
    }
    e.preventDefault();
    const dir = screenDir(goal, ...DELTA[arrow]);
    if (dir) onStep(dir, e.repeat);
  };

  return (
    <div class="iso">
      <svg
        ref={rootRef}
        class="bf-grid iso__board"
        viewBox={`${size.x} ${size.y} ${size.width} ${size.height}`}
        style={{ maxWidth: `${Math.round(size.px)}px` }}
        role="application"
        aria-label={t("iso.board", { name: props.name })}
        tabindex={0}
        data-state={review ? "review" : "play"}
        data-taps={props.onTap ? "" : undefined}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => e.currentTarget.removeAttribute("data-kbd")}
      >
        {orderBoxes(view, boxes).map((i) => {
          const item = items[i] as IsoItem;
          const box = boxes[i] as Box;
          const { color } = item;
          const faces = facesOf(view, box);
          return (
            <g key={item.id} opacity={item.opacity}>
              {color &&
                faces.map((f) => (
                  <polygon
                    key={f.side}
                    class="iso__face"
                    points={line(f.points)}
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
              {item.deco?.((x, y, z) =>
                project(view, box.x0 + x, box.y0 + y, box.z0 + z),
              )}
            </g>
          );
        })}
      </svg>
      <TurnButtons turn={clock.turn} />
      <p class="sr-only" aria-live="polite">
        {props.say}
      </p>
    </div>
  );
}
