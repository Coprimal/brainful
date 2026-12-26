import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import {
  CAMERA,
  cellBox,
  project,
  UNIT,
  type View,
} from "../../../core/iso.ts";
import {
  type Cliff,
  isFan,
  LIFT,
  nowOf,
  type State,
} from "../../../core/types/wind-sim.ts";
import { hiddenIn, partsOf } from "../../board/behind.ts";
import { line, type OnFace, xy } from "../../board/faces.ts";
import { type At, type IsoItem, roundness } from "../../board/IsoPicture";
import { type Spot, viaMs } from "../../board/isoTurn.ts";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";
import type { Dir } from "../../board/steps.ts";
import { prefersStill } from "../../help/script.ts";
import { glidesOf, stopsOf, viaOf } from "./logic.ts";
import "./shapes.css";

// What a Glide board draws, for the view and the guide: blocks, the fans with
// the air over them, gems, the flag, the walker with its wings and the ways it
// can glide from where it is.

const FAN_HIGH = 0.16;
const FAN_ROOM = 0.06;
const AIR_ROOM = 0.08;

/** The cell of a tapped item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "flag" || i === undefined ? -1 : Number(i);
}

export const under = ({ at }: State): string => `cell ${at}`;

/** The highest point ever drawn: the walker over a fan, or the flag. */
export const topOf = (cliff: Cliff): number =>
  Math.max(
    ...cliff.ground,
    ...[...cliff.fans, ...cliff.still].map(
      (cell) => (cliff.ground[cell] ?? 0) + LIFT,
    ),
  ) + 1.45;

const circle = (on: OnFace, r: number) =>
  `${line(
    Array.from({ length: 24 }, (_, i) => {
      const t = (i * Math.PI) / 12;
      return on(0.5 + Math.cos(t) * r, 0.5 + Math.sin(t) * r);
    }),
  )}Z`;

function Blades({ at, isStill }: { at: At; isStill: boolean }) {
  const wide = 1 - 2 * FAN_ROOM;
  const on: OnFace = (u, v) => at(u * wide, v * wide, FAN_HIGH);
  return (
    <g class={isStill ? "wind-off" : undefined}>
      <path class="wind-fan" d={circle(on, 0.44)} />
      {[0, 90, 180, 270].map((turn) => {
        const p = (a: number, r: number) => {
          const t = ((a + turn) * Math.PI) / 180;
          return xy(on(0.5 + Math.cos(t) * r, 0.5 + Math.sin(t) * r));
        };
        return (
          <path
            key={turn}
            class="wind-blade"
            d={`M${p(0, 0.05)}Q${p(-10, 0.3)} ${p(12, 0.4)}Q${p(52, 0.42)} ${p(60, 0.3)}Q${p(48, 0.14)} ${p(0, 0.05)}Z`}
          />
        );
      })}
    </g>
  );
}

const HIGH = LIFT - FAN_HIGH;

/** A column as high as the fan lifts, with gusts that go up in it. */
function Air({ at }: { at: At }) {
  const mid = 0.5 - AIR_ROOM;
  const r = mid * UNIT;
  const flat = r * roundness(at);
  const [low, top] = [at(mid, mid, 0), at(mid, mid, HIGH)];
  return (
    <>
      <path
        class="wind-air"
        d={`M${low.x - r} ${low.y}V${top.y}A${r} ${flat} 0 0 1 ${top.x + r} ${top.y}V${low.y}A${r} ${flat} 0 0 1 ${low.x - r} ${low.y}Z`}
      />
      <ellipse class="wind-air is-top" cx={top.x} cy={top.y} rx={r} ry={flat} />
      {[0.2, 0.46, 0.72].map((f) => (
        <g key={f} transform={`translate(${xy(at(mid, mid, HIGH * f))})`}>
          <path class="wind-gust" d="M-11 5Q0 -9 11 5M-11 13Q0 -1 11 13" />
        </g>
      ))}
    </>
  );
}

const BEND = "cubic-bezier(0.45, 0, 0.55, 1)";
/** One flap: down at full width, up with the wing drawn in a little. */
const FLAP: Keyframe[] = [
  { transform: "rotate(-20deg)", easing: BEND },
  { transform: "rotate(36deg)", offset: 0.42, easing: "ease-in" },
  { transform: "rotate(12deg) scaleX(0.84)", offset: 0.7, easing: "ease-out" },
  { transform: "rotate(-20deg)" },
];
const FLAP_MS = 520;

/**
 * The right wing. All flap to one clock, however often they are drawn anew.
 * `ms`: how long it is to be seen, when it folds again.
 */
function Wing({ ms }: { ms?: number }) {
  const ref = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    if (prefersStill()) return;
    const run = ref.current?.animate(FLAP, {
      duration: FLAP_MS,
      iterations: Number.POSITIVE_INFINITY,
    });
    if (run) run.startTime = 0;
    const end = ms && setTimeout(() => run?.cancel(), ms);
    return () => {
      clearTimeout(end);
      run?.cancel();
    };
  }, []); // eslint-disable-line
  return (
    <path
      ref={ref}
      class="wind-wing"
      d="M12 -11C15 -24 25 -31 37 -29C39 -28 39 -26 37 -24C39 -22 37 -19 33 -18.5C34 -15.5 30 -13 26 -13.500C24 -10 17 -8 12 -11Z"
    />
  );
}

const Wings = ({ ms }: { ms?: number }) => (
  <>
    {[-1, 1].map((side) => (
      <g key={side} transform={`scale(${side} 1)`}>
        <Wing ms={ms} />
      </g>
    ))}
  </>
);

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
const FOLDED = { opacity: 0, transform: "scale(0.4)" };

/**
 * Comes in, or goes once `wait` is over (ms). Run from here and not by CSS: a
 * CSS animation starts again each time the walker, or a turn of the board,
 * changes the order in which the pieces are drawn. `since`: when the move was
 * made; what is drawn anew later (after a refused step) goes on from there.
 */
function Passing(props: {
  way: "in" | "out";
  frame: Keyframe;
  ms: number;
  wait?: number;
  since?: number | undefined;
  children: ComponentChildren;
}) {
  const ref = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const { way, frame, ms, wait = 0, since } = props;
    const isStill = prefersStill();
    const run = ref.current?.animate(way === "in" ? [frame, {}] : [{}, frame], {
      duration: isStill ? 1 : ms,
      delay: isStill ? 0 : wait,
      easing: EASE,
      fill: way === "in" ? "backwards" : "forwards",
    });
    if (run && since !== undefined) run.currentTime = performance.now() - since;
  }, []); // eslint-disable-line
  return (
    <g ref={ref} class="wind-passing">
      {props.children}
    </g>
  );
}

type Look = {
  dir: Dir;
  bump?: Bump | null;
  /**
   * The move that led here, to be flown: where it began, in which room, and
   * whether it took a gem.
   */
  came?: { cliff: Cliff; from: number; dir: Dir; gem: boolean } | null;
  /** When that was, if it may be drawn again later. */
  since?: number;
  /** Whether the air over the fans is left out: the fans show which blow. */
  isAirHidden?: boolean;
};

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  room: Cliff,
  state: State,
  { dir, bump, came, since, isAirHidden }: Look,
): IsoItem[] {
  const cliff = nowOf(room, state);
  const { w, ground, fans, still, flag } = cliff;
  const { at, left } = state;
  const spot = (cell: number, up = 0) =>
    [cell % w, Math.floor(cell / w), (ground[cell] ?? 0) + up] as const;
  const stops: Spot[] | null = came
    ? stopsOf(came.cliff, came.from, came.dir)
    : null;
  const via = stops ? viaOf(stops) : undefined;
  const isAloft = isFan(cliff, at);
  const isOnStill = still.includes(at);
  const isFlown = !isAloft && via !== undefined;
  /** When the walker is there. */
  const late = via ? viaMs(via) : 0;

  const gems = left.map((cell) => gemOn(`gem ${cell}`, spot(cell)));
  if (came?.gem && isFlown) {
    // It stays until the walker is there.
    const gem = gemOn(`gem ${at}`, spot(at));
    gems.push({
      ...gem,
      deco: (p, by) => (
        <Passing
          since={since}
          way="out"
          frame={{ opacity: 0 }}
          ms={120}
          wait={late}
        >
          {gem.deco?.(p, by)}
        </Passing>
      ),
    });
  }

  let wings: ComponentChildren = null;
  // Off a fan they are open already.
  const wasOpen = came != null && isFan(came.cliff, came.from);
  // The other fans have just started.
  const isFresh = wasOpen && still.length > 0;
  const opened = (what: ComponentChildren) =>
    wasOpen ? (
      what
    ) : (
      <Passing
        way="in"
        frame={FOLDED}
        ms={160}
        wait={isAloft ? 90 : 0}
        since={since}
      >
        {what}
      </Passing>
    );
  if (isAloft) wings = <g key="open">{opened(<Wings />)}</g>;
  else if (isFlown)
    wings = (
      <g key={`${came?.from} ${at}`}>
        {opened(
          <Passing way="out" frame={FOLDED} ms={160} wait={late} since={since}>
            <Wings ms={late + 160} />
          </Passing>,
        )}
      </g>
    );

  return [
    ...ground.map((_, cell) => blockOn(`cell ${cell}`, spot(cell))),
    ...[...fans, ...still].map((cell): IsoItem => {
      const [x, y, z] = spot(cell);
      const isStill = !isFan(cliff, cell);
      return {
        id: `fan ${cell}`,
        box: cellBox(x, y, z, z + FAN_HIGH, FAN_ROOM),
        color: `color-mix(in oklab, var(--board-ink) ${isStill ? 20 : 34}%, var(--board-cell))`,
        deco: (p) => <Blades at={p} isStill={isStill} />,
      };
    }),
    ...(isAirHidden ? [] : fans).map((cell): IsoItem => {
      const [x, y, z] = spot(cell);
      return {
        id: `air ${cell}`,
        box: cellBox(x, y, z + FAN_HIGH, z + LIFT, AIR_ROOM),
        ghost: true,
        deco: (p) =>
          isFresh ? (
            <Passing way="in" frame={{ opacity: 0 }} ms={260} since={since}>
              <Air at={p} />
            </Passing>
          ) : (
            <Air at={p} />
          ),
      };
    }),
    ...gems,
    ...(flag < 0 ? [] : [flagOn(spot(flag))]),
    {
      ...walkerOn(spot(at, isAloft ? LIFT : isOnStill ? FAN_HIGH : 0), {
        dir,
        bump: bump ?? null,
        behind: wings,
        isAloft,
      }),
      via,
    },
  ];
}

/** Points to a cell or a step of a way. */
const FINE = 8;
/** The line goes at the walker's middle, and comes down to where it stands. */
const MIDDLE = 0.35;

/**
 * Where each glide from the walker's place would go: dashes, fainter behind a
 * block, and a mark where it would come to rest. `cliff`: the room as it is
 * now; `wait`: until the walker has landed.
 */
export function Ways({
  cliff,
  at,
  view,
  wait = 0,
}: {
  cliff: Cliff;
  at: number;
  view: View;
  wait?: number;
}) {
  const isHidden = hiddenIn(cliff, view);
  return (
    <g class="wind-ways" style={{ "--fly": `${Math.round(wait)}ms` }}>
      {glidesOf(cliff, at).map(({ dir }) => {
        const stops = stopsOf(cliff, at, dir) ?? [];
        const points = stops.slice(1).flatMap((b, i) => {
          const a = stops[i] as Spot;
          const isLast = i === stops.length - 2;
          return Array.from({ length: FINE + 1 }, (_, n) => {
            const f = n / FINE;
            const mix = (from: number, to: number) => from + (to - from) * f;
            // The first bit is under the walker itself.
            if ((i === 0 && f < 0.3) || (i > 0 && n === 0)) return null;
            const up = isLast ? mix(MIDDLE, 0.12) : MIDDLE;
            const v = [
              mix(a.x, b.x) + 0.5,
              mix(a.y, b.y) + 0.5,
              mix(a.z, b.z) + up,
            ] as const;
            return { p: project(view, ...v), isBehind: isHidden(v) };
          }).filter((p) => p !== null);
        });
        const end = stops[stops.length - 1] as Spot;
        const [near, tip] = points.slice(-2);
        if (!near || !tip) return null;
        const flat = Math.sin(((view.tilt ?? CAMERA) * Math.PI) / 180);
        const mark = project(view, end.x + 0.5, end.y + 0.5, end.z);
        const turn =
          (Math.atan2(tip.p.y - near.p.y, tip.p.x - near.p.x) * 180) / Math.PI;
        const behind = tip.isBehind ? "is-behind" : undefined;
        return (
          <g key={dir}>
            <ellipse
              class={`wind-land ${behind ?? ""}`}
              cx={mark.x}
              cy={mark.y}
              rx={0.3 * UNIT}
              ry={0.3 * UNIT * flat}
            />
            {partsOf(points).map(({ d, isBehind }, i) => (
              <path
                key={i}
                class={isBehind ? "wind-way is-behind" : "wind-way"}
                d={d}
              />
            ))}
            <path
              class={`wind-head ${behind ?? ""}`}
              transform={`translate(${xy(tip.p)}) rotate(${turn.toFixed(0)})`}
              d="M-8 -6.500L0 0L-8 6.500"
            />
          </g>
        );
      })}
    </g>
  );
}
