import { cellBox, type Point, project, type View } from "../../../core/iso.ts";
import { BOX_INSET, type Boxed } from "../../../core/room.ts";
import { prefersStill } from "../../help/script.ts";
import { facesOf, line, xy } from "../faces.ts";
import type { At, IsoItem } from "../IsoPicture";
import { Planks, printed } from "../RoomPieces";
import "./rewind.css";

// The faint copy of a crate at the place its last push took it from, the arrow
// that leads there, the crate's key, and the sign of such a crate where there are
// others too, drawn once for every type that has them.

const WIDE = 1 - 2 * BOX_INSET;
/** So thin, somebody can stand in it. */
const FLAT = 0.01;

/** Not in CSS: a turn draws the pieces in another order, and plays it again. */
const comeIn = (el: SVGGElement | null) => {
  if (!el || prefersStill()) return;
  el.animate([{ opacity: 0 }, {}], {
    duration: 160,
    delay: 120,
    easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    fill: "backwards",
  });
};

/** The copy of a crate; `isFree`: the crate can go there now. */
function Copy({ at, isFree }: { at: At; isFree: boolean }) {
  return (
    <g class={isFree ? "rewind-copy" : "rewind-copy is-off"}>
      {facesOf(at, WIDE, 1).map((on, i) => (
        <path
          key={i}
          class={`rewind-copy__face is-${i}`}
          d={`${line([on(0, 0), on(1, 0), on(1, 1), on(0, 1)])}Z`}
        />
      ))}
      <Planks at={at} />
    </g>
  );
}

/**
 * The copy of a crate at its old place. `isIn`: somebody or something is there
 * now; `isFree`: the crate can go there now.
 */
export const copyOn = (
  id: string,
  [x, y, z]: readonly [number, number, number],
  { isIn, isFree }: { isIn: boolean; isFree: boolean },
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + (isIn ? FLAT : 1), BOX_INSET),
  ghost: isIn,
  onCome: comeIn,
  deco: (at) => <Copy at={at} isFree={isFree} />,
});

/** The key of a crate, on its top; shown once the keys are in use. */
export function Key({ at, digit }: { at: At; digit: number }) {
  const mid = at(WIDE / 2, WIDE / 2, 1);
  return (
    <g class="rewind-key">
      <circle cx={mid.x} cy={mid.y} r={10} />
      <text x={mid.x} y={mid.y + 4.5}>
        {digit}
      </text>
    </g>
  );
}

/**
 * On every side of a crate that goes back, and on its top while a tap there does
 * it too: an arrow round to the left. `digit`: its key.
 */
export const BackSigns = (props: { at: At; digit: number; hasTop: boolean }) =>
  printed(props.at, props.hasTop, () => {
    const ring = "M35.700 29.500A25 25 0 1 1 25.400 54.300";
    const head = "M23.400 38L30.500 16.900L46 38.700Z";
    return (
      <>
        <path class="rewind-sign is-edge" d={ring + head} />
        <path class="rewind-sign" d={ring} />
        <path class="rewind-sign is-head" d={head} />
        <text class="rewind-sign__key" x={50} y={62}>
          {props.digit}
        </text>
      </>
    );
  });

/** From the middle of a crate to the middle of its old place. */
function Way({ from, to }: { from: Point; to: Point }) {
  const bend = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + 4 };
  const [dx, dy] = [to.x - bend.x, to.y - bend.y];
  const far = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / far, dy / far];
  const p = (along: number, side: number): Point => ({
    x: to.x + ux * along - uy * side,
    y: to.y + uy * along + ux * side,
  });
  const way = `M${xy(from)}Q${xy(bend)} ${xy(p(-8, 0))}`;
  const head = `${line([p(-9, -7), p(4, 0), p(-9, 7)])}Z`;
  return (
    <>
      <path class="rewind-way is-edge" d={way + head} />
      <path class="rewind-way" d={way} />
      <path class="rewind-way is-head" d={head} />
    </>
  );
}

/** The way of a crate to its old place; `isOff`: it has to stay now. */
type Back = { key: string; from: Boxed; to: Boxed; isOff: boolean };

/**
 * The arrows from the crates to their old places, pale while one has to stay.
 * `w`: how wide the board is.
 */
export function BackArrows(props: {
  w: number;
  backs: readonly Back[];
  view: View;
}) {
  const { w, backs, view } = props;
  const mid = ({ cell, z }: Boxed) =>
    project(view, (cell % w) + 0.5, Math.floor(cell / w) + 0.5, z + 0.5);
  return (
    <>
      {backs.map(({ key, from, to, isOff }) => (
        <g key={key} class={isOff ? "rewind-back is-off" : "rewind-back"}>
          <Way from={mid(from)} to={mid(to)} />
        </g>
      ))}
    </>
  );
}
