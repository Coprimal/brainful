import {
  CAMERA,
  cellBox,
  isFromBelow,
  type Point,
  project,
  type View,
} from "../../../core/iso.ts";
import {
  countedIn,
  type Hole,
  layersOf,
  type Row,
  type Solid,
  solidOf,
} from "../../../core/types/cubes-sim.ts";
import {
  type At,
  Drawing,
  type IsoItem,
  roundness,
} from "../../board/IsoPicture";
import { COUNTED, type Room, spread, WHOLE } from "./logic.ts";
import "./shapes.css";

// What Count the Cubes is drawn with, for the board and the guide: a building,
// whole or taken apart, the box it does not fill, and holes. It has no floor:
// that would hide the bottom, and look like a side without paint.

/** Cells to the left of and behind a building in the middle of its room. */
const shiftOf = (room: Room, { w, d }: Solid) => ({
  dx: (room.w - w) / 2,
  dy: (room.h - d) / 2,
});

const CUBE = "var(--cubes-cube)";
const PAINT = "var(--cubes-paint)";

/** A place of a layer without a cube. */
const bareItem = (x: number, y: number): IsoItem => ({
  id: `bare ${x} ${y}`,
  box: cellBox(x, y, 0, 0),
  color: "var(--cubes-cell)",
  bottom: "var(--cubes-cell)",
});

/** The building as it stands; a drilled cube without its holes (`Holes`). */
export function wholeItems(row: Row, room: Room): IsoItem[] {
  const solid = solidOf(row);
  const { w, d, top } = solid;
  const { dx, dy } = shiftOf(room, solid);
  const isFull = row.kind === "drilled";
  const has: Solid["has"] = isFull
    ? (x, y, z) => x >= 0 && x < w && y >= 0 && y < d && z >= 0 && z < top
    : solid.has;
  const out: IsoItem[] = [];
  for (let y = 0; y < d; y++)
    for (let x = 0; x < w; x++)
      for (let z = 0; has(x, y, z); z++) {
        const isHidden =
          z > 0 &&
          has(x + 1, y, z) &&
          has(x - 1, y, z) &&
          has(x, y + 1, z) &&
          has(x, y - 1, z) &&
          has(x, y, z + 1);
        if (isHidden) continue;
        out.push({
          id: `cube ${x} ${y} ${z}`,
          box: cellBox(dx + x, dy + y, z, z + 1),
          color: row.kind === "painted" ? PAINT : CUBE,
        });
      }
  return out;
}

/** On a cube that counts: a dot, flat on its top (`z` 1) or its bottom (0). */
const dot = (at: At, z: number) => {
  const p = at(0.5, 0.5, z);
  return (
    <ellipse
      class="cubes-dot"
      cx={p.x}
      cy={p.y}
      rx={11}
      ry={11 * roundness(at)}
    />
  );
};

/** One layer of the building; sides that were inside have no paint. */
export function layerItems(
  row: Row,
  z: number,
  isCounted: boolean,
  isBelow = false,
): IsoItem[] {
  const solid = solidOf(row);
  const counts = countedIn(row);
  const isPainted = row.kind === "painted";
  const out: IsoItem[] = [];
  for (let y = 0; y < solid.d; y++)
    for (let x = 0; x < solid.w; x++) {
      const box = cellBox(x, y, 0, 1);
      if (solid.has(x, y, z))
        out.push({
          id: `cube ${x} ${y}`,
          box,
          color: isPainted ? PAINT : CUBE,
          top: isPainted && solid.has(x, y, z + 1) ? CUBE : undefined,
          bottom: isPainted && z > 0 ? CUBE : undefined,
          deco:
            isPainted && isCounted && counts(x, y, z)
              ? (at) => dot(at, isBelow ? 0 : 1)
              : undefined,
        });
      else if (row.kind === "missing")
        out.push({
          id: `gap ${x} ${y}`,
          box,
          color: "var(--cubes-gap)",
          opacity: 0.5,
        });
      else out.push(bareItem(x, y));
    }
  return out;
}

/** The building taken apart, the top layer first. */
function Layers(props: {
  row: Row;
  room: Room;
  view: View;
  stage: number;
  text: (z: number, n: number | null) => string;
}) {
  const { row, room, view, text } = props;
  const isCounted = props.stage >= COUNTED;
  const numbers = layersOf(row);
  const { w, d } = solidOf(row);
  return (
    <g class="cubes-layers">
      {spread(room, row, view.tilt).map(({ z, x, y, scale, caption }) => {
        const items = layerItems(row, z, isCounted, isFromBelow(view));
        return (
          <g key={z}>
            <g transform={`translate(${x} ${y}) scale(${scale})`}>
              <Drawing
                view={{ ...view, w, h: d, top: 1 }}
                items={items}
                boxes={items.map((item) => item.box)}
              />
            </g>
            <text
              class="cubes-caption"
              data-counted={isCounted ? "" : undefined}
              x={x}
              y={caption}
              text-anchor="middle"
              dominant-baseline="central"
            >
              {text(z, isCounted ? (numbers[z] ?? 0) : null)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

const path = (points: readonly Point[]) =>
  points
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join("");

/** The edges of the full box; `isBack`: the one behind the building. */
function FullBox(props: {
  row: Row;
  room: Room;
  view: View;
  isBack?: boolean;
}) {
  const { room, view } = props;
  const solid = solidOf(props.row);
  const { dx, dy } = shiftOf(room, solid);
  const [x0, x1, y0, y1] = [dx, dx + solid.w, dy, dy + solid.d];
  const at = (x: number, y: number, z: number) => project(view, x, y, z);
  const corners = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ] as const;
  const isBelow = isFromBelow(view);
  const feet = corners.map(([x, y]) => at(x, y, 0));
  // The corner behind the building is the highest on the screen, from below the
  // lowest.
  const far = feet.reduce((best, p, i) => {
    const than = feet[best]?.y ?? 0;
    return (isBelow ? p.y > than : p.y < than) ? i : best;
  }, 0);
  const posts = corners.flatMap(([x, y], i) =>
    (i === far) === (props.isBack ?? false)
      ? [path([at(x, y, 0), at(x, y, solid.top)])]
      : [],
  );
  // The lid is in front and the foot behind, from below the other way round.
  const end = (props.isBack ?? false) === isBelow ? solid.top : 0;
  const edges = `${path(corners.map(([x, y]) => at(x, y, end)))}Z`;
  return <path class="cubes-box" d={posts.join("") + edges} />;
}

/** How far one looks into a hole at most, as a share of its width. */
const DEEP = 0.58;

/** The ends of the holes on the sides turned to the viewer. */
function Holes(props: {
  size: number;
  holes: readonly Hole[];
  room: Room;
  view: View;
}) {
  const { size, room, view } = props;
  const sin = Math.sin((view.angle * Math.PI) / 180);
  const cos = Math.cos((view.angle * Math.PI) / 180);
  const up = Math.sin(((view.tilt ?? CAMERA) * Math.PI) / 180);
  const [dx, dy] = [(room.w - size) / 2, (room.h - size) / 2];
  return (
    <>
      {props.holes.map(({ axis, a, b }) => {
        // Edge-on: nothing to see of that side.
        const near = axis === "x" ? sin : axis === "y" ? cos : up;
        if (Math.abs(near) < 0.02) return null;
        const face = near > 0 ? size : 0;
        const inward = near > 0 ? -1 : 1;
        /** `u`, `v` over the opening, `t` cells into the hole. */
        const at = (u: number, v: number, t: number) => {
          const n = face + inward * t;
          if (axis === "x") return project(view, dx + n, dy + a + u, b + v);
          if (axis === "y") return project(view, dx + a + u, dy + n, b + v);
          return project(view, dx + a + u, dy + b + v, n);
        };
        const [o, eu, ev, en] = [
          at(0, 0, 0),
          at(1, 0, 0),
          at(0, 1, 0),
          at(0, 0, 1),
        ];
        // One cell inward, told as steps along the opening's own two edges.
        const [ux, uy, vx, vy, nx, ny] = [
          eu.x - o.x,
          eu.y - o.y,
          ev.x - o.x,
          ev.y - o.y,
          en.x - o.x,
          en.y - o.y,
        ];
        const area = ux * vy - uy * vx;
        const across = (nx * vy - ny * vx) / area;
        const along = (ux * ny - uy * nx) / area;
        const k = Math.min(
          1,
          DEEP / Math.max(Math.abs(across), Math.abs(along)),
        );
        const range = (s: number) =>
          [Math.max(0, s * k), Math.min(1, 1 + s * k)] as const;
        const [[u0, u1], [v0, v1]] = [range(across), range(along)];
        const quad = (p0: number, p1: number, q0: number, q1: number) =>
          `${path([at(p0, q0, 0), at(p1, q0, 0), at(p1, q1, 0), at(p0, q1, 0)])}Z`;
        return (
          <g key={`${axis}${a}${b}`}>
            <path class="cubes-hole" d={quad(0, 1, 0, 1)} />
            <path class="cubes-hole__deep" d={quad(u0, u1, v0, v1)} />
          </g>
        );
      })}
    </>
  );
}

type Look = { row: Row; room: Room; view: View; stage: number };

/** What is drawn behind the cubes of a building. */
export const Behind = ({ stage, ...look }: Look) =>
  stage === WHOLE && look.row.kind === "missing" ? (
    <FullBox {...look} isBack />
  ) : null;

/** What is drawn over them; the building itself once it is taken apart. */
export function InFront(
  props: Look & { text: (z: number, n: number | null) => string },
) {
  const { row, room, view } = props;
  if (props.stage !== WHOLE) return <Layers {...props} />;
  if (row.kind === "missing")
    return <FullBox row={row} room={room} view={view} />;
  if (row.kind === "drilled")
    return <Holes size={row.size} holes={row.holes} room={room} view={view} />;
  return null;
}
