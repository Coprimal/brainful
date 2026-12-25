import { cellBox, UNIT } from "../../../core/iso.ts";
import { BOX_INSET, topOf as heightOf } from "../../../core/room.ts";
import {
  crateUnder,
  type Loft,
  type State,
} from "../../../core/types/bubble-sim.ts";
import { facesOf, line, type OnFace, xy } from "../../board/faces.ts";
import type { At, IsoItem } from "../../board/IsoPicture";
import type { Bump as Refused } from "../../board/RoomBoard";
import {
  blockOn,
  crateOn,
  flagOn,
  Planks,
  walkerOn,
} from "../../board/RoomPieces";
import { DELTA, type Dir } from "../../board/steps.ts";
import {
  besideOf,
  crateOfLetter,
  facingOf,
  heldBy,
  liftable,
  pushOf,
} from "./logic.ts";
import "./shapes.css";

// The boxes of a Bubbles board, for the view and the guide: the floor, the
// crates with a sign on those that a bubble can lift, the bubble round one of
// them with its shade below, the flag and the walker.

type Spot = readonly [x: number, y: number, z: number];

const WIDE = 1 - 2 * BOX_INSET;
/** The bubble goes clear round a crate. */
const ROUND = 0.75 * UNIT;
/** The half width of the sign on a crate; how thick the boxes on its sides are. */
const SIGN = 0.29;
const THIN = 0.03;
/** How far a crate that is held down leans up, in steps. */
const LEAN = 0.12;

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(loft: Loft, { at, crates }: State): string {
  const n = crateUnder(loft, crates, at);
  return n < 0 ? `cell ${at}` : `crate ${n}`;
}

/** The highest point ever drawn: a crate may go over the highest floor. */
export const topOf = ({ ground }: Loft) => Math.max(2, ...ground) + 2;

/** A bubble round 0,0 with its light, `r` units wide each way. */
const Bubble = ({ r }: { r: number }) => (
  <>
    <circle class="bubble-skin" r={r} />
    <g transform={`scale(${(r / 45).toFixed(3)})`}>
      <path class="bubble-gleam" d="M-35 -13A37 37 0 0 1 -13 -35" />
      <path class="bubble-gleam" d="M-5 -37.5A37 37 0 0 1 0 -38" />
      <path class="bubble-gleam is-low" d="M36 12A38 38 0 0 1 17 34" />
    </g>
  </>
);

/** The top turned by quarters until what is written on it can be read. */
function readable(on: OnFace): OnFace {
  const ways: OnFace[] = [
    on,
    (u, v) => on(1 - v, u),
    (u, v) => on(1 - u, 1 - v),
    (u, v) => on(v, 1 - u),
  ];
  // How far its lines run to the right, and how far its height goes up.
  const ease = (way: OnFace) => {
    const o = way(0, 0);
    return way(1, 0).x - o.x + (o.y - way(0, 1).y);
  };
  return ways.reduce((a, b) => (ease(b) > ease(a) + 0.01 ? b : a));
}

/**
 * Printed on every side of a crate that a bubble can lift, and on its top while a
 * tap there does it too: a bubble, or a burst on the crate that is in one.
 */
function Signs(props: { at: At; n: number; isUp: boolean; hasTop: boolean }) {
  const [left, right, top] = facesOf(props.at, WIDE, 1) as [
    OnFace,
    OnFace,
    OnFace,
  ];
  const faces = props.hasTop ? [left, right, readable(top)] : [left, right];
  return (
    <>
      {faces.map((on, i) => {
        const [o, u, v] = [on(0, 1), on(1, 1), on(0, 0)];
        const flat = [u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y]
          .map((d) => (d / 100).toFixed(4))
          .join(" ");
        return (
          <g key={i} transform={`matrix(${flat} ${xy(o)})`}>
            <circle
              class={props.isUp ? "bubble-sign is-up" : "bubble-sign"}
              cx={50}
              cy={50}
              r={100 * SIGN}
            />
            <path
              class="bubble-sign__mark"
              d={
                props.isUp
                  ? "M50 41V31M50 59V69M41 50H31M59 50H69M43.600 43.600L36.600 36.600M56.400 56.400L63.400 63.400M43.600 56.400L36.600 63.400M56.400 43.600L63.400 36.600"
                  : "M32 46A18.500 18.500 0 0 1 46 32"
              }
            />
            <text class="bubble-sign__key" x={50} y={64}>
              {props.n + 1}
            </text>
          </g>
        );
      })}
    </>
  );
}

/** Flat on the top of a crate: a tap there pushes it this way. */
function PushArrow({ at, dir }: { at: At; dir: Dir }) {
  const [dx, dy] = DELTA[dir];
  const mid = WIDE / 2;
  // Along the way, and across it.
  const points = [
    [-0.3, -0.08],
    [0.02, -0.08],
    [0.02, -0.24],
    [0.33, 0],
    [0.02, 0.24],
    [0.02, 0.08],
    [-0.3, 0.08],
  ] as const;
  const d = line(
    points.map(([a, b]) => at(mid + dx * a - dy * b, mid + dy * a + dx * b, 1)),
  );
  return <path class="bubble-push" d={`${d}Z`} />;
}

/** Where a tap finds the sides of a crate: a thin box on each. */
function sidesOf(n: number, [x, y, z]: Spot): IsoItem[] {
  const all = cellBox(x, y, z, z + 1, BOX_INSET);
  const boxes = [
    { ...all, x0: all.x0 - THIN, x1: all.x0 },
    { ...all, x0: all.x1, x1: all.x1 + THIN },
    { ...all, y0: all.y0 - THIN, y1: all.y0 },
    { ...all, y0: all.y1, y1: all.y1 + THIN },
  ];
  return boxes.map((box, i) => ({ id: `side ${n} ${i}`, box }));
}

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  loft: Loft,
  state: State,
  moves: string,
  bump: Refused | null = null,
): IsoItem[] {
  const { w, ground, flag } = loft;
  const { at, crates, up } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const asked = crateOfLetter(bump?.letter ?? "");
  const held = asked < 0 ? -1 : heldBy(loft, state, asked);

  const on = crateUnder(loft, crates, at);
  const canLift = liftable(loft, state);
  const besides = besideOf(loft, state);

  const boxes = crates.map(({ cell, z }, n): IsoItem => {
    const item = crateOn(`crate ${n}`, spot(cell, z));
    const push = pushOf(loft, state, n);
    return {
      ...item,
      nudge:
        bump && n === held ? { x: 0, y: 0, z: LEAN, n: bump.n } : undefined,
      deco: (p) => (
        <>
          <Planks at={p} />
          {push && <PushArrow at={p} dir={push} />}
          {canLift.includes(n) && (
            <Signs
              at={p}
              n={n}
              isUp={n === up}
              hasTop={n !== on && !besides.includes(n)}
            />
          )}
          {n === up && (
            <g transform={`translate(${xy(p(WIDE / 2, WIDE / 2, 0.5))})`}>
              <g class="bubble-ball">
                <Bubble r={ROUND} />
              </g>
            </g>
          )}
        </>
      ),
    };
  });

  // Where the crate in the air would land: nobody walks there meanwhile.
  const lifted = crates[up];
  const shades: IsoItem[] = [];
  if (lifted) {
    const others = crates.filter((_, n) => n !== up);
    const z = heightOf(loft, others, lifted.cell);
    const [x, y] = spot(lifted.cell, z);
    if (z < lifted.z)
      shades.push({
        id: "shade",
        box: cellBox(x, y, z, z, BOX_INSET),
        room: BOX_INSET,
        ghost: true,
        deco: (p) => (
          <path
            class="bubble-shade"
            d={`${line([p(0, 0, 0), p(WIDE, 0, 0), p(WIDE, WIDE, 0), p(0, WIDE, 0)])}Z`}
          />
        ),
      });
  }

  // Beside the walker a tap on the top is a step, and one on a side is not.
  const sides = besides.flatMap((n) => {
    const crate = crates[n];
    return crate ? sidesOf(n, spot(crate.cell, crate.z)) : [];
  });

  const isStep = bump !== null && asked < 0;
  const look = facingOf(isStep ? bump.letter : moves);
  return [
    ...ground.map((z, cell) => blockOn(`cell ${cell}`, spot(cell, z))),
    ...shades,
    ...boxes,
    ...sides,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightOf(loft, crates, at)), {
        dir: look,
        bump: isStep ? { dir: look, n: bump.n } : null,
      }),
      on: on < 0 ? undefined : `crate ${on}`,
    },
  ];
}
