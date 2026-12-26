import { useId } from "preact/hooks";
import { BASE, cellBox, UNIT } from "../../../core/iso.ts";
import { BOX_INSET } from "../../../core/room.ts";
import { facesOf, line, type OnFace, upright } from "../faces.ts";
import { type At, type IsoItem, roundness } from "../IsoPicture";
import { blockOn } from "../RoomPieces";
import "./lift.css";

// The plates with their buttons, the lifts on their posts and the signs on a
// crate that holds a plate down, drawn once for every type that has them. A
// plate and its lifts are a `pair`, 0 or 1: that gives their color and sign.

/** How thick the slab of a lift and the tile of a plate are, let into the floor. */
const SLAB = 0.16;
const TILE = 0.08;
/** How far a button stands out while nothing is on it. */
const BUTTON = 0.2;
const POST = 0.22;
const WIDE = 1 - 2 * BOX_INSET;

const HUES = ["var(--board-key-4)", "var(--board-key-3)"] as const;
const hueOf = (pair: number) => HUES[pair] ?? HUES[0];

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

/**
 * On the sides of a crate that holds down the plate of `pair`; `isAside`: small
 * in a corner, clear of the crate's own sign.
 */
export const heldSigns = (at: At, pair: number, isAside = false) => (
  <g style={{ "--hue": hueOf(pair) }}>
    {facesOf(at, WIDE, 1)
      .slice(0, 2)
      .map((on, i) => (
        <Sign
          key={i}
          on={isAside ? (u, v) => on(u - 0.31, v - 0.29) : on}
          pair={pair}
          r={isAside ? 0.16 : 0.24}
          class="lift-held"
        />
      ))}
  </g>
);

type Spot = readonly [x: number, y: number, z: number];

/** The floor under a plate or a lift, cut lower by so much. */
const cutOn = (id: string, [x, y, z]: Spot, by: number): IsoItem => ({
  ...blockOn(id, [x, y, z]),
  box: cellBox(x, y, -BASE, z - by),
});

type Plate = {
  pair: number;
  /** Something is on it. */
  isDown: boolean;
  /** The id of each part; `cell` is the floor under it. */
  idOf: (part: "cell" | "plate" | "button") => string;
};

/** A plate let into the floor, with its button; `z`: how high the floor is. */
export const plateOn = (
  [x, y, z]: Spot,
  { pair, isDown, idOf }: Plate,
): IsoItem[] => [
  cutOn(idOf("cell"), [x, y, z], TILE),
  {
    id: idOf("plate"),
    box: cellBox(x, y, z - TILE, z),
    color: `color-mix(in oklab, ${hueOf(pair)} 46%, var(--board-cell))`,
  },
  {
    id: idOf("button"),
    box: cellBox(x, y, z, z + 0.01),
    deco: (at) => <Button at={at} pair={pair} isDown={isDown} />,
  },
];

type Lift = {
  pair: number;
  /** How high its slab is now. */
  top: number;
  /** By how many steps it moves now, after all others: see `IsoItem`. */
  late: number | undefined;
  /** The id of each part; `cell` is the floor under it. */
  idOf: (part: "cell" | "post" | "lift") => string;
};

/** A lift on its post; `z`: how high the floor is that it is let into. */
export const liftOn = (
  [x, y, z]: Spot,
  { pair, top, late, idOf }: Lift,
): IsoItem[] => [
  cutOn(idOf("cell"), [x, y, z], SLAB),
  {
    id: idOf("post"),
    box: cellBox(x, y, z - SLAB, top - SLAB, POST),
    color: `color-mix(in oklab, ${hueOf(pair)} 45%, var(--board-cell))`,
    grows: true,
    late,
  },
  {
    id: idOf("lift"),
    box: cellBox(x, y, top - SLAB, top),
    color: hueOf(pair),
    room: 0,
    late,
    deco: (at) => <Slab at={at} pair={pair} />,
  },
];
