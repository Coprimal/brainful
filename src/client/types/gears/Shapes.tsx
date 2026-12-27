import type { ComponentChildren, RefObject } from "preact";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import type { Way } from "../../../core/types/gears-sim.ts";
import { type Board, fitsOf, runOf, wheelsOf } from "./logic.ts";
import {
  mesh,
  outline,
  type Place,
  type Places,
  ratesOf,
  UNIT,
  WIDTH,
} from "./places.ts";
import "../../board/board.css";
import "./view.css";

// The "gears" board's drawings, in its own units, shared by the view and the
// guide. The pieces are drawn round 0 0; `Scene` is a whole board of them. How
// far a wheel has turned is never rendered: `useMotion` writes it on the nodes.
// All of them need a parent with the class `gears-scene`.

const range = (length: number) => Array.from({ length }, (_, i) => i);
const at = ([x, y]: Place) => `translate(${x} ${y})`;

/** A bent arrow round a gear's middle, in the color of the text. */
export function Turn({
  r,
  way,
  width,
}: {
  r: number;
  way: Way;
  width: number;
}) {
  const from = way > 0 ? -2.85 : Math.PI + 2.85;
  const to = way > 0 ? -0.6 : Math.PI + 0.6;
  const head = width * 1.9;
  const point = (a: number, far = r) =>
    `${(far * Math.cos(a)).toFixed(2)} ${(far * Math.sin(a)).toFixed(2)}`;
  const tip = to + (way * head * 1.5) / r;
  return (
    <g class="gears-turn">
      <path
        class="gears-turn__line"
        d={`M${point(from)}A${r} ${r} 0 0 ${way > 0 ? 1 : 0} ${point(to)}`}
        stroke-width={width}
      />
      <path
        class="gears-turn__head"
        d={`M${point(tip)}L${point(to, r + head)}L${point(to, r - head)}Z`}
      />
    </g>
  );
}

/** The arrow of a gear with a face: it goes round what is in the middle. */
const Round = ({ r, way }: { r: number; way: Way }) => (
  <Turn
    r={r * UNIT * (r === 2 ? 0.63 : 0.6)}
    way={way}
    width={r === 2 ? 2.3 : 2.8}
  />
);

type CogProps = {
  r: number;
  kind: "mine" | "motor" | "bell" | "still";
  /** Its number (`wheelsOf`), for `useMotion`. */
  wheel?: number;
  /** What does not turn with it. */
  children?: ComponentChildren;
};

function Cog({ r, kind, wheel, children }: CogProps) {
  const shape = useMemo(() => outline(r), [r]);
  return (
    <g class={`gears-cog is-${kind}`}>
      <g data-wheel={wheel}>
        <path class="gears-cog__body" d={shape} />
        {kind === "mine" && <Holes r={r} />}
      </g>
      {children}
    </g>
  );
}

/** They let the turn be seen. */
function Holes({ r }: { r: number }) {
  const far = r * UNIT * 0.56;
  const count = r + 1;
  return (
    <>
      {range(count).map((i) => {
        const a = (i * 2 * Math.PI) / count;
        return (
          <circle
            key={i}
            class="gears-cog__hole"
            cx={(far * Math.cos(a)).toFixed(2)}
            cy={(far * Math.sin(a)).toFixed(2)}
            r={Math.min(r * UNIT * 0.2, 7.5)}
          />
        );
      })}
      <circle class="gears-cog__hub" r={4.5} />
    </>
  );
}

/** `way`: shown by an arrow, where nothing moves. */
type Shown = { r: number; wheel?: number; way?: Way | 0 };

/** A gear of the tray. */
export const Gear = ({ r, wheel, way }: Shown) => (
  <Cog r={r} kind="mine" wheel={wheel}>
    {!!way && (
      <>
        <circle class="gears-cog__cover" r={r * UNIT * 0.82} />
        <Round r={r} way={way} />
      </>
    )}
  </Cog>
);

export const Motor = ({ r, wheel, way }: Shown & { way: Way }) => (
  <Cog r={r} kind="motor" wheel={wheel}>
    <path
      class="gears-bolt"
      d="M2 -12L-7 2H-1L-2 12L7 -2H1Z"
      transform={
        r === 2 ? "translate(0 3.5) scale(.7)" : "translate(0 4) scale(.95)"
      }
    />
    <Round r={r} way={way} />
  </Cog>
);

/** `wants`: the way it has to turn; `way`: the one it does turn. */
export function Bell({ r, wheel, way, wants }: Shown & { wants: Way }) {
  const look = way ? (way === wants ? " is-right" : " is-wrong") : "";
  const k = r === 2 ? 0.75 : 1.1;
  return (
    <Cog r={r} kind="bell" wheel={wheel}>
      <g class={`gears-bell${look}`}>
        <circle class="gears-bell__face" r={r * UNIT * 0.82} />
        <g transform={`translate(0 ${3 * k}) scale(${k})`}>
          <g class="gears-bell__sway" data-bell={wheel}>
            <path d="M-7 4C-5 2 -5.500 -1 -5 -3.500C-4.500 -7 -2 -8.500 0 -8.500S4.500 -7 5 -3.500C5.500 -1 5 2 7 4Z" />
            <circle cy={6.2} r={2} />
          </g>
        </g>
        <Round r={r} way={wants} />
      </g>
    </Cog>
  );
}

/** Asleep, or woken when it turns. */
export const Sleeper = ({
  r,
  wheel,
  way,
  isWoken = !!way,
}: Shown & { isWoken?: boolean }) => (
  <Cog r={r} kind="still" wheel={wheel}>
    <g class="gears-face" transform={`scale(${(r / 2.4).toFixed(2)})`}>
      <circle class="gears-face__skin" r={15} />
      {isWoken ? (
        <>
          {[-6, 6].map((x) => (
            <g key={x}>
              <circle class="gears-face__eye" cx={x} cy={-1} r={3.6} />
              <circle class="gears-face__dot" cx={x} cy={-1} r={1.4} />
            </g>
          ))}
          <circle class="gears-face__dot" cy={7.5} r={2.4} />
        </>
      ) : (
        <path
          class="gears-face__line"
          d="M-9 -1q3 3.500 6 0M3 -1q3 3.500 6 0M-2 6h4"
        />
      )}
    </g>
    {!isWoken && (
      <text class="gears-face__z" x={r * UNIT * 0.72} y={-r * UNIT * 0.85}>
        z
      </text>
    )}
    {!!way && <Turn r={r * UNIT * 0.8} way={way} width={2.3} />}
  </Cog>
);

/** `ghost`: the radius of the gear that could go there; `isOver`: it is held
 * over it. */
export const Peg = ({
  ghost,
  isOver,
}: {
  ghost?: number;
  isOver?: boolean;
}) => (
  <g class={`gears-peg${ghost ? " is-free" : ""}${isOver ? " is-over" : ""}`}>
    {ghost && <circle class="gears-peg__ghost" r={ghost * UNIT} />}
    <circle class="gears-peg__base" r={7} />
    <circle class="gears-peg__dot" r={2.4} />
  </g>
);

/** Where two gears want to turn the same way. */
export const Jam = () => (
  <g class="gears-jam">
    <circle r={9} />
    <path d="M-3.500 -3.500L3.500 3.500M3.500 -3.500L-3.500 3.500" />
  </g>
);

export const placeOf = (b: Board, places: Places, gear: number): Place =>
  places.pegs[b.on.indexOf(gear)] ?? places.tray[gear];

/** A gear in the hand: where its middle is, and the peg under it. */
export type Held = { gear: number; at: Place; over: number | null };

export type SceneProps = {
  board: Board;
  places: Places;
  /** In the place of the field and the tray under it. */
  ground?: ComponentChildren;
  /** The gear to place: it has a ring, and ghosts show where it fits. */
  chosen?: number | null;
  /** The gear of the last hint: a ring too. */
  hinted?: number | null;
  held?: Held | null;
  /** The gear drawn over the others. */
  top?: number | null;
  /** The peg the keys are on; seen under `data-kbd` only. */
  peg?: number | null;
  /** Arrows in the place of motion. */
  isStill?: boolean;
};

export function Scene(props: SceneProps) {
  const { board, places, ground, held, top, peg, isStill } = props;
  const { chosen = null, hinted = null } = props;
  const { data, on } = board;
  const { motor, bells, still, tray } = data;
  const { gears, ways, jams } = runOf(board);
  const wheels = wheelsOf(board);
  /** How a wheel turns; 0 in the tray too. */
  const wayOf = (wheel: number) =>
    jams.length > 0 ? 0 : (ways[wheels.indexOf(wheel)] ?? 0);
  const fits = chosen === null ? [] : fitsOf(board, chosen);
  const sleepers = 1 + bells.length;
  const first = sleepers + still.length;
  const { floor, height, fixed, pegs, small } = places;
  // The held gear last, so that it is drawn over the others.
  const drawn = [...tray.keys()].sort(
    (a, b) => Number(a === top) - Number(b === top),
  );
  const picked = peg == null ? null : on[peg];
  return (
    <>
      {ground ?? (
        <>
          <rect class="gears-tray" width={WIDTH} height={height} />
          <rect class="gears-field" width={WIDTH} height={floor} />
          <path class="gears-floor" d={`M0 ${floor}H${WIDTH}`} />
        </>
      )}
      {pegs.map((place, i) => (
        <g key={i} transform={at(place)}>
          <Peg
            ghost={
              chosen !== null && fits.includes(i) ? tray[chosen] : undefined
            }
            isOver={held?.over === i}
          />
        </g>
      ))}
      {places.tray.map(([x, y], i) => (
        <circle key={i} class="gears-spot" cx={x} cy={y} r={3} />
      ))}
      <g transform={at(fixed[0])}>
        <Motor r={motor[2]} wheel={0} way={motor[3]} />
      </g>
      {bells.map(([, , r, wants], i) => (
        <g key={i} transform={at(fixed[1 + i])}>
          <Bell r={r} wheel={1 + i} way={wayOf(1 + i)} wants={wants} />
        </g>
      ))}
      {still.map(([, , r], i) => {
        const way = wayOf(sleepers + i);
        return (
          <g key={i} transform={at(fixed[sleepers + i])}>
            <Sleeper
              r={r}
              wheel={sleepers + i}
              way={isStill ? way : 0}
              isWoken={way !== 0}
            />
          </g>
        );
      })}
      {drawn.map((gear) => {
        const r = tray[gear];
        const isHeld = held?.gear === gear;
        const [x, y] = isHeld ? held.at : placeOf(board, places, gear);
        const scale = isHeld || on.includes(gear) ? 1 : small;
        return (
          <g
            key={gear}
            class={`gears-one${isHeld ? " is-held" : ""}`}
            style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }}
          >
            <Gear
              r={r}
              wheel={first + gear}
              way={isStill ? wayOf(first + gear) : 0}
            />
            {(gear === chosen || gear === hinted) && (
              <circle class="gears-ring" r={r * UNIT + 5} />
            )}
          </g>
        );
      })}
      {jams.map(([i, j]) => {
        const [a, b] = [gears[i], gears[j]];
        const k = a[2] / (a[2] + b[2]);
        const [x, y] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        return (
          <g key={`${i} ${j}`} transform={at([x * UNIT, y * UNIT])}>
            <Jam />
          </g>
        );
      })}
      {peg != null && (
        <circle
          class="gears-ring gears-pick"
          transform={at(pegs[peg])}
          r={picked === null ? 13 : tray[picked] * UNIT + 5}
        />
      )}
    </>
  );
}

// ---- What moves. ----

/** Most of a frame that counts (ms): after a long one it goes on, no jump. */
const FRAME = 50;
/** Radians in a ms at the rim of radius 1: a gear of 2 turns by 0.9 a second. */
const SPEED = 1.8 / 1000;
/** How much faster all goes once it is won. */
const CHEER = 1.6;
const DEGREES = 180 / Math.PI;

/**
 * The turn of the wheels and the sway of the bells in a scene that is on the
 * page. A wheel keeps its angle from board to board.
 */
function motionOf(svg: SVGSVGElement) {
  const spins: Element[] = [];
  for (const node of svg.querySelectorAll<SVGElement>("[data-wheel]"))
    spins[Number(node.dataset.wheel)] = node;
  const swings = [...svg.querySelectorAll("[data-bell]")];
  const angles = spins.map(() => 0);
  let wheels: number[] = [];
  let rates: number[] = [];
  /** The bells that turn as they should. */
  let rings: boolean[] = [];
  let isJammed = false;
  let motor = 1;
  /** In ms. */
  let clock = 0;

  const paint = (isWon: boolean) => {
    // Stuck: it trembles where it is.
    const shake = isJammed ? 0.02 * Math.sin((clock * 40 * SPEED) / motor) : 0;
    wheels.forEach((wheel, i) => {
      const turn = (angles[wheel] + shake * rates[i]) * DEGREES;
      spins[wheel].setAttribute("transform", `rotate(${turn.toFixed(2)})`);
    });
    const sway = Math.sin(clock / 70) * (isWon ? 20 : 9);
    swings.forEach((node, i) => {
      node.setAttribute(
        "transform",
        `rotate(${rings[i] ? sway.toFixed(1) : 0})`,
      );
    });
  };
  return {
    /** Another board: what meshes with what, and who drives whom. */
    show(b: Board) {
      const run = runOf(b);
      isJammed = run.jams.length > 0;
      wheels = wheelsOf(b);
      motor = b.data.motor[2];
      rates = ratesOf({ ...run, jams: [] });
      rings = b.data.bells.map((bell, i) => {
        return !isJammed && run.ways[1 + i] === bell[3];
      });
      const turned = mesh(
        run,
        wheels.map((wheel) => angles[wheel]),
      );
      wheels.forEach((wheel, i) => {
        angles[wheel] = turned[i];
      });
      paint(false);
    },
    /** Goes on by `ms`; `isWon`: faster, and the bells ring louder. */
    go(ms: number, isWon = false) {
      clock += ms;
      const turn = ((ms * SPEED) / motor) * (isWon ? CHEER : 1);
      if (!isJammed)
        wheels.forEach((wheel, i) => {
          angles[wheel] += turn * rates[i];
        });
      paint(isWon);
    },
  };
}

/** Keeps the scene in `svg` turning while `isOn`; `isWon`: see `go`. */
export function useMotion(
  svg: RefObject<SVGSVGElement | null>,
  board: Board,
  isOn: boolean,
  isWon = false,
) {
  const motion = useRef<ReturnType<typeof motionOf>>(undefined);
  useLayoutEffect(() => {
    if (!svg.current) return;
    motion.current ??= motionOf(svg.current);
    motion.current.show(board);
  }, [board]);
  useLayoutEffect(() => {
    if (!isOn) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function frame(at) {
      motion.current?.go(Math.min(FRAME, Math.max(0, at - last)), isWon);
      last = at;
      raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  }, [isOn, isWon]);
}
