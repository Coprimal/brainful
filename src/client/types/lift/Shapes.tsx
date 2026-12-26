import { useId } from "preact/hooks";
import { BASE, cellBox, UNIT } from "../../../core/iso.ts";
import { BOX_INSET } from "../../../core/room.ts";
import {
  crateUnder,
  floorOf,
  type Hall,
  heightIn,
  isPressed,
  type State,
} from "../../../core/types/lift-sim.ts";
import { facesOf, line, type OnFace, upright } from "../../board/faces.ts";
import { type At, type IsoItem, roundness } from "../../board/IsoPicture";
import {
  type Bump,
  blockOn,
  crateOn,
  flagOn,
  Planks,
  PushArrow,
  walkerOn,
} from "../../board/RoomPieces";
import { facingOf, movedOf, pushOf } from "./logic.ts";
import "./shapes.css";

// The boxes of a Lifts board, for the view and the guide: the floor, the plates
// with their buttons, the lifts on their posts, crates, the flag, the walker.

/** How thick the slab of a lift and the tile of a plate are, let into the floor. */
const SLAB = 0.16;
const TILE = 0.08;
/** How far a button stands out while nothing is on it. */
const BUTTON = 0.2;
const POST = 0.22;
const WIDE = 1 - 2 * BOX_INSET;

const HUES = ["var(--board-key-4)", "var(--board-key-3)"] as const;
const hueOf = (pair: number) => HUES[pair] ?? HUES[0];

/** The cell of an item, for a tap, or -1. */
export function cellOf({ crates }: State, id: string): number {
  const [kind, i] = id.split(" ");
  if (i === undefined) return -1;
  return kind === "crate" ? (crates[Number(i)]?.cell ?? -1) : Number(i);
}

/** The item the walker stands on. */
export function under(hall: Hall, state: State): string {
  const { at, crates } = state;
  const n = crateUnder(floorOf(hall, state), crates, at);
  if (n >= 0) return `crate ${n}`;
  if (hall.pairs.some(({ lifts }) => lifts.includes(at))) return `lift ${at}`;
  return hall.pairs.some(({ plate }) => plate === at)
    ? `plate ${at}`
    : `cell ${at}`;
}

/** The highest point ever drawn: somebody on a crate on the highest floor. */
export const topOf = ({ ground, pairs, up }: Hall) =>
  Math.max(
    2,
    ...ground,
    ...pairs.flatMap(({ lifts }) => lifts.map((c) => (ground[c] ?? 0) + up)),
  ) + 2;

const ring = (on: OnFace, r: number) =>
  `${line(
    Array.from({ length: 24 }, (_, i) => {
      const a = (i * Math.PI) / 12;
      return on(0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a));
    }),
  )}Z`;

/** The sign of a color, the same on its plate and its lifts: a diamond, a ring. */
function Sign(props: { on: OnFace; pair: number; r: number; class?: string }) {
  const { on, pair, r } = props;
  const d =
    pair === 0
      ? `${line([on(0.5 - r, 0.5), on(0.5, 0.5 - r), on(0.5 + r, 0.5), on(0.5, 0.5 + r)])}Z`
      : ring(on, r * 0.95) + ring(on, r * 0.48);
  return <path class={props.class ?? "lift-sign"} fill-rule="evenodd" d={d} />;
}

/** A round button; under a weight it goes down until it is level. */
function Button(props: { at: At; pair: number; isDown: boolean }) {
  const { at, pair, isDown } = props;
  const hole = useId();
  const [low, top] = [at(0.5, 0.5, 0), at(0.5, 0.5, BUTTON)];
  const r = 0.36 * UNIT;
  const flat = r * roundness(at);
  const on = upright((u, v) => at(u, v, BUTTON));
  const foot = `A${r} ${flat} 0 0 1 ${low.x - r} ${low.y}`;
  return (
    <>
      <ellipse class="lift-hole" cx={low.x} cy={low.y} rx={r} ry={flat} />
      <clipPath id={hole}>
        <path
          d={`M${low.x - r} ${low.y}V${top.y - 2 * r}H${low.x + r}V${low.y}${foot}Z`}
        />
      </clipPath>
      <g clip-path={`url(#${hole})`}>
        <g
          class={isDown ? "lift-button is-down" : "lift-button"}
          style={{ "--hue": hueOf(pair), "--down": `${low.y - top.y}px` }}
        >
          <path
            class="lift-button__side"
            d={`M${top.x - r} ${top.y}V${low.y + r}H${top.x + r}V${top.y}Z`}
          />
          <ellipse
            class="lift-button__top"
            cx={top.x}
            cy={top.y}
            rx={r}
            ry={flat}
          />
          <Sign on={on} pair={pair} r={0.24} />
        </g>
      </g>
    </>
  );
}

/** The edge of the slab and the sign on it. */
const Slab = ({ at, pair }: { at: At; pair: number }) => (
  <Sign on={upright((u, v) => at(u, v, SLAB))} pair={pair} r={0.3} />
);

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  hall: Hall,
  state: State,
  moves: string,
  {
    bump = null,
    before = null,
  }: { bump?: Bump | null; before?: State | null } = {},
): IsoItem[] {
  const { w, ground, flag, pairs } = hall;
  const { at, crates } = state;
  const floor = floorOf(hall, state);
  const moved = movedOf(hall, state, before);
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;

  const floors = ground.flatMap((z, cell): IsoItem[] => {
    const [x, y] = spot(cell, z);
    const block = blockOn(`cell ${cell}`, [x, y, z]);
    /** The block, cut lower by so much. */
    const cut = (by: number) => ({
      ...block,
      box: cellBox(x, y, -BASE, z - by),
    });
    const plate = pairs.findIndex((p) => p.plate === cell);
    const lift = pairs.findIndex((p) => p.lifts.includes(cell));
    if (plate >= 0)
      return [
        cut(TILE),
        {
          id: `plate ${cell}`,
          box: cellBox(x, y, z - TILE, z),
          color: `color-mix(in oklab, ${hueOf(plate)} 46%, var(--board-cell))`,
        },
        {
          id: `button ${cell}`,
          box: cellBox(x, y, z, z + 0.01),
          deco: (p) => (
            <Button
              at={p}
              pair={plate}
              isDown={isPressed(
                pairs[plate] ?? { plate: -1, lifts: [] },
                state,
              )}
            />
          ),
        },
      ];
    if (lift < 0) return [block];
    const top = floor[cell] ?? z;
    const late = moved[cell] || undefined;
    return [
      cut(SLAB),
      {
        id: `post ${cell}`,
        box: cellBox(x, y, z - SLAB, top - SLAB, POST),
        color: `color-mix(in oklab, ${hueOf(lift)} 45%, var(--board-cell))`,
        grows: true,
        late,
      },
      {
        id: `lift ${cell}`,
        box: cellBox(x, y, top - SLAB, top),
        color: hueOf(lift),
        room: 0,
        late,
        deco: (p) => <Slab at={p} pair={lift} />,
      },
    ];
  });

  const boxes = crates.map(({ cell, z }, n): IsoItem => {
    const push = pushOf(hall, state, n);
    const held = pairs.findIndex((p) => p.plate === cell);
    return {
      ...crateOn(`crate ${n}`, spot(cell, z)),
      late: moved[cell] || undefined,
      deco: (p) => (
        <>
          <Planks at={p} />
          {held >= 0 && z === ground[cell] && (
            <g style={{ "--hue": hueOf(held) }}>
              {facesOf(p, WIDE, 1)
                .slice(0, 2)
                .map((on, i) => (
                  <Sign
                    key={i}
                    on={on}
                    pair={held}
                    r={0.24}
                    class="lift-held"
                  />
                ))}
            </g>
          )}
          {push && <PushArrow at={p} dir={push} />}
        </>
      ),
    };
  });

  return [
    ...floors,
    ...boxes,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    ...(at < 0
      ? []
      : [
          {
            ...walkerOn(spot(at, heightIn(hall, state, at)), {
              dir: bump?.dir ?? facingOf(moves),
              bump,
            }),
            late: moved[at] || undefined,
          },
        ]),
  ];
}
