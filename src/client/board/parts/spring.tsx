import { cellBox, type Dir, UNIT } from "../../../core/iso.ts";
import { line } from "../faces.ts";
import { type At, type IsoItem, roundness } from "../IsoPicture";
import { DELTA } from "../steps.ts";
import "./spring.css";

// A spring, and its plate with an arrow, which can also lie flat on a floor,
// drawn once for every type that has them.

/** The spring's plate: how high it lies, and half of its width (steps, cells). */
export const PLATE = 0.6;
const WIDE = 0.34;
/** The room round a spring in its cell. */
const INSET = 0.14;

/** A flat ring round the cell's middle, `h` steps over its foot. */
function ring(at: At, mid: number, r: number, h: number, name: string) {
  const p = at(mid, mid, h);
  return (
    <ellipse
      key={h}
      class={name}
      cx={p.x}
      cy={p.y}
      rx={r * UNIT}
      ry={r * UNIT * roundness(at)}
    />
  );
}

/** The plate with its arrow; `high`: its top, `mid`: the middle of its cell. */
export function Plate({
  at,
  mid,
  high,
  dir,
}: {
  at: At;
  mid: number;
  high: number;
  dir: Dir;
}) {
  const [dx, dy] = DELTA[dir];
  const p = ([a, b]: readonly [number, number]) =>
    at(mid + dx * a - dy * b, mid + dy * a + dx * b, high);
  const arrow = (
    [
      [-0.24, -0.065],
      [0.02, -0.065],
      [0.02, -0.19],
      [0.27, 0],
      [0.02, 0.19],
      [0.02, 0.065],
      [-0.24, 0.065],
    ] as const
  ).map(p);
  return (
    <>
      {ring(at, mid, WIDE, high - 0.07, "bounce-plate is-edge")}
      {ring(at, mid, WIDE, high, "bounce-plate")}
      <path class="bounce-arrow" d={`${line(arrow)}Z`} />
    </>
  );
}

/** A spring with an arrow on its plate; a fixed one is gray. */
function Spring({ at, dir, isFixed }: { at: At; dir: Dir; isFixed: boolean }) {
  const mid = 0.5 - INSET;
  return (
    <g class={isFixed ? "bounce-spring is-fixed" : "bounce-spring"}>
      {ring(at, mid, WIDE - 0.02, 0.03, "bounce-plate")}
      {[0.14, 0.26, 0.38, 0.5].map((h) => ring(at, mid, 0.2, h, "bounce-coil"))}
      <Plate at={at} mid={mid} high={PLATE} dir={dir} />
    </g>
  );
}

export const springOn = (
  id: string,
  [x, y, z]: readonly [number, number, number],
  dir: Dir,
  isFixed: boolean,
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + PLATE, INSET),
  deco: (at) => <Spring at={at} dir={dir} isFixed={isFixed} />,
});
