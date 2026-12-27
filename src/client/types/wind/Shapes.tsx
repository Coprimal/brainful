import type { ComponentChildren } from "preact";
import type { View } from "../../../core/iso.ts";
import {
  type Cliff,
  isFan,
  LIFT,
  nowOf,
  type State,
} from "../../../core/types/wind-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { type Spot, viaMs } from "../../board/isoTurn.ts";
import {
  airOn,
  FAN_HIGH,
  FOLDED,
  fanOn,
  Glides,
  Passing,
  Wings,
} from "../../board/parts/wind";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";
import type { Dir } from "../../board/steps.ts";
import { glidesOf, stopsOf, viaOf } from "./logic.ts";

// What a Glide board draws, for the view and the guide: blocks, the fans with
// the air over them, gems, the flag, the walker with its wings and the ways it
// can glide from where it is.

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
    ...[...fans, ...still].map((cell) =>
      fanOn(`fan ${cell}`, spot(cell), !isFan(cliff, cell)),
    ),
    ...(isAirHidden ? [] : fans).map((cell): IsoItem => {
      const air = airOn(`air ${cell}`, spot(cell), LIFT);
      if (!isFresh) return air;
      return {
        ...air,
        deco: (p, by) => (
          <Passing way="in" frame={{ opacity: 0 }} ms={260} since={since}>
            {air.deco?.(p, by)}
          </Passing>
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

/**
 * Where each glide from the walker's place would go. `cliff`: the room as it is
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
  const glides = glidesOf(cliff, at).map(({ dir }) => ({
    dir,
    stops: stopsOf(cliff, at, dir) ?? [],
  }));
  const room = { ...cliff, heights: cliff.ground };
  return <Glides room={room} glides={glides} view={view} wait={wait} />;
}
