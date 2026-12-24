import { useRef } from "preact/hooks";
import {
  CAMERA,
  type Point,
  project,
  shadeOf,
  type View,
} from "../../../core/iso.ts";
import {
  areaOf,
  axesOf,
  type Cut,
  cutLines,
  dot,
  HOME,
  hull,
  type Side,
  type SolidName,
  sidesOf,
  times,
  unit,
  type Vec,
} from "../../../core/types/slice-sim.ts";
import { ink } from "../../board/IsoPicture";
import { LINE, OPEN, WHOLE } from "./logic.ts";
import "./shapes.css";

// What Slices is drawn with, for the board and the guide: a solid with a
// see-through plane in it, whole or opened, and the flat shapes to choose from.
//
// Both halves of a solid are convex, so nothing needs an order but the halves
// themselves: the one behind the plane, the plane, the one in front.

const SOLID = "var(--slice-solid)";
/** The one flat tone of a curved side; a flat one is shaded by its direction. */
const ROUND_TONE = 0.6;

/** Half the edge of the plane, the same for every cut: it tells nothing. */
const PLANE = 1.75;
/** Half the picture, in board units: a turned plane fits in. */
const ROOM = 142;

const SPHERE: Vec[] = Array.from({ length: 11 }, (_, i) => {
  const up = Math.PI * ((i + 1) / 12 - 0.5);
  return Array.from({ length: 48 }, (_, j): Vec => {
    const t = (2 * Math.PI * j) / 48;
    const r = 1.2 * Math.cos(up);
    return [r * Math.cos(t), r * Math.sin(t), 1.2 * Math.sin(up)];
  });
}).flat();

const cornersOf = (solid: SolidName): readonly Vec[] =>
  solid === "sphere" ? SPHERE : sidesOf(solid).flatMap((s) => s.points);

/** The part of a side with dot(p, n) >= d. */
function clip(points: readonly Vec[], n: Vec, d: number): Vec[] {
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length] as Vec;
    const [sa, sb] = [dot(a, n) - d, dot(b, n) - d];
    const out: Vec[] = sa >= 0 ? [a] : [];
    if (sa * sb < 0) {
      const t = sa / (sa - sb);
      out.push([
        a[0] + t * (b[0] - a[0]),
        a[1] + t * (b[1] - a[1]),
        a[2] + t * (b[2] - a[2]),
      ]);
    }
    return out;
  });
}

const path = (points: readonly Point[]) =>
  `${points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("")}Z`;

/** Where the solid is seen from. */
export type Look = Pick<View, "angle" | "tilt">;

const at = ({ angle, tilt }: Look): View => ({ ...HOME, angle, tilt });
const on = (view: View, p: Vec) => project(view, p[0], p[1], p[2]);

/** The way from the solid to the viewer. */
function towardOf({ angle, tilt = CAMERA }: Look): Vec {
  const [a, up] = [(angle * Math.PI) / 180, (tilt * Math.PI) / 180];
  return [Math.sin(a) * Math.cos(up), Math.cos(a) * Math.cos(up), Math.sin(up)];
}

const shadeOfSide = ({ normal: [x, y] }: Side, angle: number) => {
  const a = (angle * Math.PI) / 180;
  const flat = Math.hypot(x, y);
  return flat < 1e-6
    ? 0
    : flat * shadeOf((x * Math.cos(a) - y * Math.sin(a)) / flat);
};

/** The half with dot(p, n) >= d, without the side the plane made. */
function Half(props: {
  solid: SolidName;
  n: Vec;
  d: number;
  /** The corners of the cut. */
  rim: readonly Vec[];
  look: Look;
}) {
  const { solid, n, d, look } = props;
  const view = at(look);
  const toward = towardOf(look);
  const body = path(
    hull(
      [...cornersOf(solid).filter((p) => dot(p, n) >= d), ...props.rim].map(
        (p) => on(view, p),
      ),
    ),
  );
  return (
    <>
      <path
        class="slice-body"
        d={body}
        style={{ fill: ink(SOLID, 20 * ROUND_TONE) }}
      />
      {sidesOf(solid).map((s, i) => {
        if (s.round || dot(s.normal, toward) < 1e-3) return null;
        const points = clip(s.points, n, d);
        return points.length < 3 ? null : (
          <path
            key={i}
            class="slice-side"
            d={path(points.map((p) => on(view, p)))}
            style={{ fill: ink(SOLID, 20 * shadeOfSide(s, look.angle)) }}
          />
        );
      })}
      <path class="slice-side is-outline" d={body} />
    </>
  );
}

/** How far the front half goes when it slides away, in cells. */
const AWAY = 1.1;

/**
 * A solid and its plane, drawn round (0, 0). Once it is open the same half
 * stays away, also when the board is turned.
 */
export function Solid(props: {
  solid: SolidName;
  cut: Cut;
  look: Look;
  stage: number;
}) {
  const { solid, cut, look, stage } = props;
  const view = at(look);
  const toward = towardOf(look);
  const dir = unit(cut.n);
  const sideOf = (): 1 | -1 => (dot(dir, toward) < 0 ? -1 : 1);
  const gone = useRef<1 | -1 | null>(null);
  /** It has slid away: it does not again when the board is turned back. */
  const isAway = useRef(false);
  if (stage < OPEN) {
    gone.current = null;
    isAway.current = false;
  } else gone.current ??= sideOf();

  /** `front` looks to the viewer; the plane is at `d` along it. */
  const front = times(dir, sideOf());
  const d = cut.d * sideOf();
  const lines = cutLines(solid, cut);
  const rim = lines.flatMap(({ a, b }) => [a, b]);
  const [u, v] = axesOf(dir);
  const corner = (i: number, j: number) =>
    on(view, [
      dir[0] * cut.d + PLANE * (u[0] * i + v[0] * j),
      dir[1] * cut.d + PLANE * (u[1] * i + v[1] * j),
      dir[2] * cut.d + PLANE * (u[2] * i + v[2] * j),
    ]);
  const half = { solid, rim, look };
  const behind = <Half {...half} n={times(front, -1)} d={-d} />;
  const before = <Half {...half} n={front} d={d} />;
  const plane = (
    <path
      class="slice-plane"
      d={path([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)])}
    />
  );
  const rimPath = path(hull(rim.map((p) => on(view, p))));

  if (gone.current !== null) {
    const isOpenToUs = gone.current === sideOf();
    if (!isOpenToUs) {
      isAway.current = true;
      return (
        <>
          {plane}
          {before}
        </>
      );
    }
    const go = on(view, times(front, AWAY));
    return (
      <>
        {behind}
        {plane}
        <path class="slice-cut" d={rimPath} />
        {!isAway.current && (
          <g
            class="slice-gone"
            onAnimationEnd={() => {
              isAway.current = true;
            }}
            style={{ "--go": `${go.x.toFixed(1)}px, ${go.y.toFixed(1)}px` }}
          >
            {before}
          </g>
        )}
      </>
    );
  }
  const drawn = lines
    .filter(({ normal }) => dot(normal, toward) > 0)
    .map(({ a, b }) => {
      const [p, q] = [on(view, a), on(view, b)];
      return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
    })
    .join("");
  return (
    <>
      {behind}
      {plane}
      {before}
      {stage >= LINE && (
        <g class="slice-line">
          <path class="is-hidden" d={rimPath} />
          <path d={drawn} />
        </g>
      )}
    </>
  );
}

/** A solid as a picture of its own, for the guide. */
export const SolidPicture = (props: {
  solid: SolidName;
  cut: Cut;
  width: number;
  stage?: number;
}) => (
  <svg
    class="slice-picture"
    viewBox={`${-ROOM} ${-ROOM} ${2 * ROOM} ${2 * ROOM}`}
    style={{ width: `${props.width}px` }}
    aria-hidden="true"
    focusable="false"
  >
    <Solid
      solid={props.solid}
      cut={props.cut}
      look={HOME}
      stage={props.stage ?? WHOLE}
    />
  </svg>
);

/** An option is as large as a square with this edge, of 80. */
const EDGE = 44;
/** A long shape gets smaller: it has to fit in. */
const LONGEST = 70;

/** A flat shape to choose, all of them equally large. */
export function Shape({ shape }: { shape: readonly Point[] }) {
  const xs = shape.map((p) => p.x);
  const ys = shape.map((p) => p.y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const k = Math.min(
    EDGE / Math.sqrt(areaOf(shape)),
    LONGEST / Math.max(right - left, bottom - top),
  );
  return (
    <svg
      class="slice-shape"
      viewBox="-40 -40 80 80"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={path(
          shape.map((p) => ({
            x: (p.x - (left + right) / 2) * k,
            y: (p.y - (top + bottom) / 2) * k,
          })),
        )}
      />
    </svg>
  );
}
