import type { ComponentChildren, JSX } from "preact";
import { useMemo } from "preact/hooks";
import type { Point } from "../../core/iso.ts";
import { ink } from "./IsoPicture";
import {
  ARROW_R,
  type Arrow,
  cross,
  dot,
  eyeOf,
  type Look,
  matrixOf,
  onScreen,
  plus,
  type Shape,
  slabsOf,
  spun,
  times,
  unit,
  type Vec,
} from "./layerShape.ts";
import "./layers.css";

// A solid whose layers turn, drawn round (0, 0), for the boards and the
// guides. What a turn cuts it into bulges nowhere inward, so the parts go from
// back to front along the axis, and of each only the sides turned to us.

/** What the stickers look like: by the letter of a color. */
export type Skin = {
  colors: Readonly<Record<string, string>>;
  /** The outline of a sticker, one cell large round (0, 0), and its signs. */
  tile: string;
  signs: Readonly<Record<string, ComponentChildren>>;
};

/** A layer on its way: `by` degrees from where it belongs. */
export type Spin = { grip: string; by: number };

const RAD = Math.PI / 180;
/** Where the light comes from: the left of the viewer, and above. */
const lightOf = (angle: number): Vec =>
  unit([
    -0.4 * Math.cos(angle * RAD) + 0.45 * Math.sin(angle * RAD),
    0.4 * Math.sin(angle * RAD) + 0.45 * Math.cos(angle * RAD),
    0.9,
  ]);

const path = (points: readonly Point[]) =>
  `${points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("")}Z`;

const matrix = (m: readonly number[]) =>
  `matrix(${m.map((v) => v.toFixed(2)).join(" ")})`;

/** Ink on the body, and at most on a sticker (%): its color must stay clear. */
const BODY = 30;
const STICKER = 6;

export function LayerSolid(props: {
  shape: Shape;
  skin: Skin;
  /** The color of every sticker, one letter each. */
  s: string;
  look: Look;
  spin?: Spin | null;
  /** The sticker with the mark round it. */
  marked?: number | null;
  /** The part a hint turned. */
  hinted?: string | null;
}): JSX.Element {
  const { shape, skin, s, look, spin, marked, hinted } = props;
  const grip = spin?.grip ?? null;
  const slabs = useMemo(() => slabsOf(shape, grip), [shape, grip]);
  const lit = useMemo(
    () =>
      new Set(
        hinted
          ? slabsOf(shape, hinted).flatMap((b) =>
              b.isTurning ? b.stickers : [],
            )
          : [],
      ),
    [shape, hinted],
  );
  const eye = eyeOf(look);
  const light = lightOf(look.angle);
  const axis: Vec = (grip && shape.grips[grip]?.axis) || [0, 0, 1];
  const ordered = dot(axis, eye) > 0 ? slabs : [...slabs].reverse();
  return (
    <g class="layers">
      {ordered.map((slab, n) => {
        const by = slab.isTurning ? (spin?.by ?? 0) : 0;
        const at = (p: Vec) => onScreen(look, spun(p, axis, by));
        const dark = (normal: Vec) =>
          (1 - dot(spun(normal, axis, by), light)) / 1.4;
        const isSeen = (normal: Vec) => dot(spun(normal, axis, by), eye) > 1e-3;
        return (
          <g key={n}>
            {slab.sides.map(
              ({ normal, points }, i) =>
                isSeen(normal) && (
                  <path
                    key={i}
                    class="layers__body"
                    d={path(points.map(at))}
                    style={{
                      fill: ink("var(--layers-body)", BODY * dark(normal)),
                    }}
                  />
                ),
            )}
            {slab.stickers.map((i) => {
              const it = shape.stickers[i];
              const normal = it && shape.sides[it.side]?.normal;
              if (!it || !normal || !isSeen(normal)) return null;
              const color = s[i] ?? "a";
              const turned = {
                center: spun(it.center, axis, by),
                u: spun(it.u, axis, by),
                v: spun(it.v, axis, by),
              };
              return (
                <g
                  key={i}
                  class="layers__sticker"
                  data-lit={lit.has(i) ? "" : undefined}
                  data-marked={marked === i ? "" : undefined}
                  transform={matrix(matrixOf(look, turned))}
                  style={{ "--sticker": skin.colors[color] }}
                >
                  <path
                    d={skin.tile}
                    style={{
                      fill: ink("var(--sticker)", STICKER * dark(normal)),
                    }}
                  />
                  <g class="layers__sign">{skin.signs[color]}</g>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

/** The arrows round a marked sticker. */
export function TurnArrows(props: {
  arrows: readonly Arrow[];
  look: Look;
  /** With the number of its key at each one that a key alone turns. */
  hasNumbers?: boolean;
}): JSX.Element {
  const { arrows, look } = props;
  const ahead = arrows.filter((a) => props.hasNumbers && a.by > 0);
  return (
    <g class="layers__arrows">
      {arrows.map((arrow) => (
        <g
          key={`${arrow.grip}${arrow.by}`}
          transform={matrix(matrixOf(look, arrow))}
        >
          <circle class="layers__disc" r={ARROW_R} />
          <path class="layers__way" d="M-.15 0h.27M.02-.11l.12 .11l-.12 .11" />
        </g>
      ))}
      {ahead.map((arrow, i) => {
        const p = onScreen(look, plus(arrow.center, arrow.u, 0.5));
        return (
          <text key={arrow.grip} class="layers__number" x={p.x} y={p.y}>
            {i + 1}
          </text>
        );
      })}
    </g>
  );
}

/** Degrees of a hint's arrow, and points on the way. */
const SWEEP = 80;
const POINTS = 16;

/** A bent arrow round a part, on the side turned to us: the way it turns. */
export function BentArrow(props: {
  shape: Shape;
  grip: string;
  by: number;
  look: Look;
}): JSX.Element | null {
  const { shape, grip, by, look } = props;
  const cut = shape.grips[grip];
  if (!cut) return null;
  const { axis, lo, hi } = cut;
  const mid = (Math.max(lo, -9) + hi) / 2;
  // As wide as the part's stickers go, and a little more.
  const wide = Math.max(
    ...shape.stickers.flatMap((s) => {
      const up = dot(s.center, axis);
      return up > lo - 1e-6 && up < hi + 1e-6
        ? [Math.sqrt(Math.max(0, dot(s.center, s.center) - up * up))]
        : [];
    }),
  );
  const eye = eyeOf(look);
  // From the middle of the part toward us, in the plane it turns in.
  const flat = plus(eye, axis, -dot(eye, axis));
  const from =
    dot(flat, flat) > 1e-3 ? unit(flat) : unit(cross(axis, [0.3, 0.5, 0.8]));
  const way = Math.sign(by);
  const points = Array.from({ length: POINTS + 1 }, (_, i) =>
    onScreen(
      look,
      plus(
        times(axis, mid),
        spun(from, axis, way * SWEEP * (i / POINTS - 0.5)),
        wide * 1.18,
      ),
    ),
  );
  const [a, b] = [points[POINTS - 1], points[POINTS]];
  if (!a || !b) return null;
  const turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const line = path(points).slice(0, -1);
  return (
    <g class="layers__bent">
      <path class="layers__bent-edge" d={line} />
      <path class="layers__bent-line" d={line} />
      <path
        class="layers__bent-tip"
        transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${turn.toFixed(0)})`}
        d="M12 0L-6 -10L-6 10Z"
      />
    </g>
  );
}
