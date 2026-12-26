import { useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  CAMERA,
  HOME_ANGLE,
  type Pivot,
  quarterTurn,
  TILTS,
} from "../../core/iso.ts";
import { prefersStill } from "../help/script.ts";

// The clock of a 3D board: how far it is turned and where its moving pieces
// are, frame by frame. Everything here is projected anew each frame, so no CSS
// animation can do it.

/** Keep equal to --dur-slow and --dur-fast in motion.css. */
const TURN_MS = 320;
const STEP_MS = 160;
/** More for each step a piece climbs or falls. */
const RISE_MS = 60;
/** For each cell or step of a way with stops: a flight, a glide, a ride. It
 * takes as long as a step at least. */
const WAY_MS = 90;
/** For a part of the board that turns by a quarter. */
export const QUARTER_MS = 280;
/** What a press shows at once, before the first frame. */
const FRAME_MS = 16;

/** The corner of a piece's box nearest to 0, in grid units. */
export type Spot = { x: number; y: number; z: number };

const easeOut = (f: number) => 1 - (1 - f) ** 3;
/** Softer: one step runs on into the next. */
const easeStep = (f: number) => 1 - (1 - f) ** 1.6;

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/**
 * Where a piece is on its step from a to b, `f` of the way (0 to 1). Up: first
 * it rises, then it goes over the edge; down the same backwards. `room` is how
 * far it may go sideways before it touches the next cell.
 */
export function between(a: Spot, b: Spot, f: number, room: number): Spot {
  // Straight up or down: no edge to go over.
  if (a.x === b.x && a.y === b.y) return { ...b, z: lerp(a.z, b.z, f) };
  if (b.z > a.z) return between(b, a, 1 - f, room);
  const fall = (a.z - b.z) * 0.8;
  const free = 1 - room;
  const way = f * (fall > 0 ? Math.max(1, free + fall) : 1);
  const over = Math.min(1, way);
  const down = fall > 0 ? Math.min(1, Math.max(0, way - free) / fall) : 0;
  return {
    x: lerp(a.x, b.x, over),
    y: lerp(a.y, b.y, over),
    z: lerp(a.z, b.z, down),
  };
}

/**
 * Where a piece belongs. `via`: the stops on its way there, the first of them
 * where it sets off, each as how far it is from the end. So pieces that go
 * together, one on top of the other, hand in the same. `on`: the piece that
 * lifts it, the water or the crate under it: when only its height changes, it
 * lies on that piece on the way, and of several on the highest. `late`: the last part of its way, straight up
 * (under 0: down) by so many steps, once every piece has made the rest of it: a
 * lift, with what it takes along. The end that `via` counts from is after it.
 *
 * What turns is a piece too: `isTurn`, and x is how many quarters it has gone,
 * each tap one more, so that the fourth goes on and never spins back. `turn`:
 * the one a piece stands on, with its pivot as seen from the piece's corner.
 */
export type Place = Spot & {
  via?: readonly Spot[] | undefined;
  on?: string | readonly string[] | undefined;
  late?: number | undefined;
  /** In a picture that is only half a move: `late` is still to come. */
  isHalf?: boolean;
  isTurn?: boolean;
  turn?: (Pivot & { id: string }) | undefined;
};

/**
 * Where a piece is drawn. `ride`: turned from there about that pivot, `by`
 * degrees clockwise. It is that of the step drawn now: the piece may have been
 * sent on already, off what turns.
 */
export type Shown = Spot & {
  ride?: NonNullable<Place["turn"]> & { by: number };
};

/** Where every moving piece is, by its id. */
export type Places = Readonly<Record<string, Place>>;

/**
 * The pieces on their way, all in one line: a step takes every piece from one
 * picture of the board to the next, so a pushed crate never sets off before
 * its walker is there. `ms`: how long the first step has run.
 */
export type Track = { at: Places; todo: readonly Places[]; ms: number };

const same = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y && a.z === b.z;

/** The way from a to b with all its stops, if `via` sets off from a. */
function wayOf(a: Spot, b: Place): Spot[] | null {
  if (!b.via) return null;
  const way = b.via.map((v) => ({ x: b.x + v.x, y: b.y + v.y, z: b.z + v.z }));
  const first = way[0];
  const isHere =
    first && Math.hypot(first.x - a.x, first.y - a.y, first.z - a.z) < 0.001;
  return isHere ? [...way, { x: b.x, y: b.y, z: b.z }] : null;
}

const legsOf = (way: readonly Spot[]) =>
  way.slice(1).map((b, i) => {
    const a = way[i] as Spot;
    return { a, b, long: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) };
  });

/** How long a piece takes for its `via`, the stops as in Place (ms). */
export const viaMs = (via: readonly Spot[]): number =>
  Math.max(
    STEP_MS,
    WAY_MS *
      legsOf([...via, { x: 0, y: 0, z: 0 }]).reduce(
        (sum, l) => sum + l.long,
        0,
      ),
  );

/** How long a piece takes that goes a step, or only up or down by so many (ms). */
export const riseMs = (steps: number): number =>
  STEP_MS + RISE_MS * Math.abs(steps);

/** The stops as seen from where the piece is before its part `late`. */
const viaBefore = (via: Place["via"], late: number) =>
  late ? via?.map((v) => ({ ...v, z: v.z + late })) : via;

/**
 * How long a move takes in which these pieces fly or are lifted (ms): the
 * longest `via`, and then the longest part `late`. 0 when none does either.
 * `least`: how long something else goes at the same time as the `via`.
 */
export function moveMs(
  pieces: readonly Pick<Place, "via" | "late">[],
  least = 0,
): number {
  const flights = pieces.map(({ via, late = 0 }) => {
    const way = viaBefore(via, late);
    return way ? viaMs(way) : 0;
  });
  const flight = Math.max(least, ...flights);
  const rise = Math.max(0, ...pieces.map(({ late = 0 }) => Math.abs(late)));
  // A step is counted before the lifts, also when nothing else moves.
  return rise ? Math.max(STEP_MS, flight) + riseMs(rise) : flight;
}

/** Where it is after `f` (0 to 1) of its way: straight on, always as fast. */
function along(way: readonly Spot[], f: number): Spot {
  const legs = legsOf(way);
  let rest = f * legs.reduce((sum, l) => sum + l.long, 0);
  for (const { a, b, long } of legs) {
    if (rest < long) {
      const g = rest / long;
      return {
        x: lerp(a.x, b.x, g),
        y: lerp(a.y, b.y, g),
        z: lerp(a.z, b.z, g),
      };
    }
    rest -= long;
  }
  return way[way.length - 1] as Spot;
}

/** The quarters that what it stands on takes piece `id` round, or 0. */
function ridden(from: Places, to: Places, id: string): number {
  const [a, b] = [from[id], to[id]];
  if (!a || !b?.turn) return 0;
  const { turn } = b;
  const by = (to[turn.id]?.x ?? 0) - (from[turn.id]?.x ?? 0);
  const was = quarterTurn(b, turn, -by);
  const isRide = a.z === b.z && Math.hypot(was.x - a.x, was.y - a.y) < 0.001;
  return isRide ? by : 0;
}

/** How long one piece takes: more for each step up or down. */
function longOf(a: Spot, b: Place): number {
  if (same(a, b)) return 0;
  if (b.isTurn) return QUARTER_MS;
  const way = wayOf(a, b);
  return way
    ? Math.max(
        STEP_MS,
        WAY_MS * legsOf(way).reduce((sum, l) => sum + l.long, 0),
      )
    : riseMs(b.z - a.z);
}

/** A move up to where the late pieces set off, or null if they don't. */
function halfOf(from: Places, to: Places): Places | null {
  const late = Object.entries(to).filter(([, b]) => b.late);
  // Undone moves go the other way: then all goes at once.
  const isNow = late.every(([id, { x, y, z, late = 0 }]) => {
    const a = from[id];
    // Heights are not whole: a slab lies a little under its floor.
    const isLow = a && Math.abs(a.z - (z - late)) < 0.001;
    return a && (a.x !== x || a.y !== y || isLow);
  });
  if (!late.length || !isNow) return null;
  return Object.fromEntries(
    Object.entries(to).map(([id, b]) => {
      const { z, via, late = 0 } = b;
      const way = viaBefore(via, late);
      return [id, { ...b, z: z - late, via: way, isHalf: true }];
    }),
  );
}

/**
 * Sends the pieces on to new places. One cell away, or by a way with stops,
 * they go there after the steps not finished yet; further (a reset), or with
 * other pieces than before, they are there at once.
 */
export function send(t: Track, to: Places): Track {
  const from = t.todo[t.todo.length - 1] ?? t.at;
  const pairs = Object.entries(to).map(([id, b]) => [from[id], b, id] as const);
  const isNear = ([a, b, id]: readonly [Spot | undefined, Place, string]) =>
    a !== undefined &&
    (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 1.001 ||
      wayOf(a, b) !== null ||
      ridden(from, to, id) !== 0);
  if (pairs.length !== Object.keys(from).length || !pairs.every(isNear))
    return { at: to, todo: [], ms: 0 };
  if (pairs.every(([a, b]) => a !== undefined && same(a, b))) return t;
  const half = halfOf(from, to);
  return { ...t, todo: [...t.todo, ...(half ? [half] : []), to] };
}

/** How many moves are waiting: two halves are one. */
const waiting = (todo: readonly Places[]) =>
  Math.max(
    1,
    todo.filter((to) => !Object.values(to).some((b) => b.isHalf)).length,
  );

/** `ms` later; with more steps waiting they go that much faster. */
export function advance(t: Track, ms: number): Track {
  let { at, ms: run } = t;
  const todo = [...t.todo];
  let rest = ms;
  for (let to = todo[0]; to && rest > 0; to = todo[0]) {
    const from = at;
    const long = Math.max(
      ...Object.entries(to).map(([id, b]) => longOf(from[id] ?? b, b)),
    );
    const fast = waiting(todo);
    const left = (long - run) / fast;
    if (rest < left) {
      run += rest * fast;
      break;
    }
    rest -= left;
    at = to;
    run = 0;
    todo.shift();
  }
  return { at, todo, ms: run };
}

/** Where piece `id` is drawn now. */
export function shown(t: Track, id: string, room: number): Shown | undefined {
  const at = t.at[id];
  const next = t.todo[0];
  const to = next?.[id];
  if (next && to?.turn && ridden(t.at, next, id) !== 0) {
    const turn = to.turn.id;
    const { x, y, z } = to;
    const gone = (shown(t, turn, 0)?.x ?? 0) - (next[turn]?.x ?? 0);
    return { x, y, z, ride: { ...to.turn, by: 90 * gone } };
  }
  if (!at || !to || same(at, to)) return at;
  const f = Math.min(1, t.ms / longOf(at, to));
  const isUpright = at.x === to.x && at.y === to.y;
  const under = (isUpright ? [to.on ?? []].flat() : []).flatMap((on) => {
    const [was, will] = [t.at[on], next?.[on]];
    // What does not move now lifts nothing: a crate that a lift takes up once
    // the water under it is gone.
    if (!was || !will || was.z === will.z) return [];
    // How far over the other's foot it lies on it: 0 on the water, 1 on a crate.
    const over = Math.min(at.z - was.z, to.z - will.z);
    return [(shown(t, on, 0) ?? will).z + over];
  });
  if (under.length > 0) {
    // It waits on the lower of its two places until the other piece comes.
    const [low, high] = [Math.min(at.z, to.z), Math.max(at.z, to.z)];
    return { ...to, z: Math.min(high, Math.max(low, ...under)) };
  }
  const way = wayOf(at, to);
  return way ? along(way, f) : between(at, to, easeStep(f), room);
}

/** How far one turn of the view goes, when a board does not say. */
const QUARTER = 90;
/** A drag past this many degrees goes on to the next turn. */
const NEXT = 30;

/**
 * Where a drag lets the board go: how many turns from the one it stood at.
 * `off`: how far it is from there, `by`: how far this drag took it, `step`:
 * how far one turn goes (degrees).
 */
export const turnsOf = (off: number, by: number, step = QUARTER) =>
  // `+ 0`: never -0.
  by < 0
    ? Math.ceil((off - step + NEXT) / step) + 0
    : Math.floor((off + step - NEXT) / step) + 0;

/** The turns back to the angle a board starts at, the short way round. */
export const turnsHome = (goal: number, step = QUARTER) => {
  const all = 360 / step;
  const gone = ((((goal - HOME_ANGLE) / step) % all) + all) % all;
  return gone > all / 2 ? all - gone : 0 - gone;
};

/** The one of `tilts` nearest to `tilt`: there a board comes to rest. */
const restOf = (tilt: number, tilts: readonly number[]) =>
  tilts.reduce((a, b) => (Math.abs(b - tilt) < Math.abs(a - tilt) ? b : a));

export type Clock = {
  /** The angle drawn now, and the one the board turns to. */
  angle: number;
  goal: number;
  /** The same for how high the camera stands. */
  tilt: number;
  tiltGoal: number;
  /** One turn, a quarter as a rule: 1 moves the front of the board to the left, -1 right. */
  turn: (by: 1 | -1) => void;
  /** 1 moves the front of the board down, so that more of its top is seen. */
  lean: (by: 1 | -1) => void;
  /** Follows a drag: degrees from where it was grabbed; `down`: see `lean`. */
  drag: (by: number, down: number) => void;
  /** Let go: it comes to rest at a turn; how many it went on (`turn`). */
  drop: () => number;
  /** Back to how it stood at the start; how many turns it went on. */
  home: () => number;
  isHeld: () => boolean;
  /** Where the piece `id` is drawn now. */
  spot: (id: string) => Shown | undefined;
};

/** The places a piece may take; `room`: see `between`. */
export type Moving = Place & { room: number };

type State = {
  goal: number;
  from: number;
  tilt: number;
  tiltFrom: number;
  /** Of the turn, 0 to 1. */
  f: number;
  track: Track;
  /** While dragged: where it was grabbed, and how far since. */
  held?: { at: number; by: number; tilt: number; down: number };
};

const angleOf = (s: State) =>
  s.held ? s.held.at + s.held.by : lerp(s.from, s.goal, easeOut(s.f));

const tiltOf = (s: State, tilts: readonly number[]) =>
  s.held
    ? Math.min(
        Math.max(...tilts),
        Math.max(Math.min(...tilts), s.held.tilt + s.held.down),
      )
    : lerp(s.tiltFrom, s.tilt, easeOut(s.f));

const isBusy = (s: State) => s.f < 1 || s.track.todo.length > 0;

const pass = (s: State, ms: number) => {
  s.f = Math.min(1, s.f + ms / TURN_MS);
  s.track = advance(s.track, ms);
};

/**
 * Hand in where every moving piece belongs now; the clock takes it there from
 * where the picture is. With reduced motion it is there at once. `tilts`: the
 * heights the camera may rest at, from the lowest; `step`: how far one turn of
 * the view goes, in degrees.
 */
export function useIsoClock(
  pieces: Record<string, Moving> = {},
  tilts = TILTS,
  step = QUARTER,
): Clock {
  const [, draw] = useState(0);
  const ref = useRef<State>(undefined);
  const start = restOf(CAMERA, tilts);
  ref.current ??= {
    goal: HOME_ANGLE,
    from: HOME_ANGLE,
    tilt: start,
    tiltFrom: start,
    f: 1,
    track: { at: {}, todo: [], ms: 0 },
  };
  const state = ref.current;
  const angle = angleOf(state);
  const tilt = tiltOf(state, tilts);

  const still = prefersStill();
  const wasBusy = isBusy(state);
  state.track = still
    ? { at: pieces, todo: [], ms: 0 }
    : send(state.track, pieces);
  const busy = isBusy(state);
  // The first picture after a press has moved already.
  if (busy && !wasBusy) pass(state, FRAME_MS);

  useLayoutEffect(() => {
    if (!busy) return;
    let before = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      // After a hidden tab the clock goes on, it does not catch up.
      pass(state, Math.min(64, Math.max(0, now - before)));
      before = now;
      draw((n) => n + 1);
      if (isBusy(state)) id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [busy, state]);

  const go = (by: number, tilt: number) => {
    state.from = angleOf(state);
    state.tiltFrom = tiltOf(state, tilts);
    state.tilt = tilt;
    state.held = undefined;
    state.goal += step * by;
    state.f = prefersStill() ? 1 : FRAME_MS / TURN_MS;
    draw((n) => n + 1);
  };
  const lean = (by: number) =>
    go(0, tilts[tilts.indexOf(state.tilt) + by] ?? state.tilt);
  const drag = (by: number, down: number) => {
    const { at, tilt } = state.held ?? {
      at: angleOf(state),
      tilt: tiltOf(state, tilts),
    };
    state.held = { at, by, tilt, down };
    state.f = 1;
    draw((n) => n + 1);
  };
  const drop = () => {
    if (!state.held) return 0;
    const by = turnsOf(angleOf(state) - state.goal, state.held.by, step);
    go(by, restOf(tiltOf(state, tilts), tilts));
    return by;
  };
  const home = () => {
    const by = turnsHome(state.goal, step);
    go(by, start);
    return by;
  };

  return {
    angle,
    goal: state.goal,
    tilt,
    tiltGoal: state.tilt,
    turn: (by) => go(by, state.tilt),
    lean,
    drag,
    drop,
    home,
    isHeld: () => state.held !== undefined,
    spot: (id) => shown(state.track, id, pieces[id]?.room ?? 0),
  };
}
