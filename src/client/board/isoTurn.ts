import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { CAMERA, HOME_ANGLE, TILTS } from "../../core/iso.ts";
import { prefersStill } from "../help/script.ts";

// The clock of a 3D board: how far it is turned and where its moving pieces
// are, frame by frame. Everything here is projected anew each frame, so no CSS
// animation can do it.

/** Keep equal to --dur-slow and --dur-fast in motion.css. */
const TURN_MS = 320;
const STEP_MS = 160;
/** More for each step a piece climbs or falls. */
const RISE_MS = 60;
/** For each cell or step of a way with stops: a flight, a glide, a ride. */
const WAY_MS = 90;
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
 * lifts it: when only its height changes, it lies on that piece on the way.
 */
export type Place = Spot & {
  via?: readonly Spot[] | undefined;
  on?: string | undefined;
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

/** How long one piece takes: more for each step up or down. */
function longOf(a: Spot, b: Place): number {
  if (same(a, b)) return 0;
  const way = wayOf(a, b);
  return way
    ? WAY_MS * legsOf(way).reduce((sum, l) => sum + l.long, 0)
    : STEP_MS + RISE_MS * Math.abs(b.z - a.z);
}

/**
 * Sends the pieces on to new places. One cell away, or by a way with stops,
 * they go there after the steps not finished yet; further (a reset), or with
 * other pieces than before, they are there at once.
 */
export function send(t: Track, to: Places): Track {
  const from = t.todo[t.todo.length - 1] ?? t.at;
  const pairs = Object.entries(to).map(([id, b]) => [from[id], b] as const);
  const isNear = ([a, b]: readonly [Spot | undefined, Place]) =>
    a !== undefined &&
    (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 1.001 || wayOf(a, b) !== null);
  if (pairs.length !== Object.keys(from).length || !pairs.every(isNear))
    return { at: to, todo: [], ms: 0 };
  if (pairs.every(([a, b]) => a !== undefined && same(a, b))) return t;
  return { ...t, todo: [...t.todo, to] };
}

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
    const left = (long - run) / todo.length;
    if (rest < left) {
      run += rest * todo.length;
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
export function shown(t: Track, id: string, room: number): Spot | undefined {
  const at = t.at[id];
  const to = t.todo[0]?.[id];
  if (!at || !to || same(at, to)) return at;
  const f = Math.min(1, t.ms / longOf(at, to));
  const lift = to.on !== undefined && at.x === to.x && at.y === to.y;
  const under = lift ? shown(t, to.on as string, 0) : undefined;
  if (under) {
    // It waits on the lower of its two places until the other piece comes.
    const [low, high] = [Math.min(at.z, to.z), Math.max(at.z, to.z)];
    return { ...to, z: Math.min(high, Math.max(low, under.z)) };
  }
  const way = wayOf(at, to);
  return way ? along(way, f) : between(at, to, easeStep(f), room);
}

/** A drag past this many degrees goes on to the next quarter. */
const NEXT = 30;

/**
 * Where a drag lets the board go: how many quarters from the one it stood at.
 * `off`: how far it is from there, `by`: how far this drag took it (degrees).
 */
export const quartersOf = (off: number, by: number) =>
  // `+ 0`: never -0.
  by < 0
    ? Math.ceil((off - 90 + NEXT) / 90) + 0
    : Math.floor((off + 90 - NEXT) / 90) + 0;

/** The height nearest to `tilt` that a board comes to rest at. */
const restOf = (tilt: number) =>
  TILTS.reduce((a, b) => (Math.abs(b - tilt) < Math.abs(a - tilt) ? b : a));

const [LOWEST, HIGHEST] = [Math.min(...TILTS), Math.max(...TILTS)];

export type Clock = {
  /** The angle drawn now, and the one the board turns to. */
  angle: number;
  goal: number;
  /** The same for how high the camera stands. */
  tilt: number;
  tiltGoal: number;
  /** A quarter turn: 1 moves the front of the board to the left, -1 right. */
  turn: (by: 1 | -1) => void;
  /** 1 moves the front of the board down, so that more of its top is seen. */
  lean: (by: 1 | -1) => void;
  /** Follows a drag: degrees from where it was grabbed; `down`: see `lean`. */
  drag: (by: number, down: number) => void;
  /** Let go: it comes to rest at a quarter; how many it went on (`turn`). */
  drop: () => number;
  isHeld: () => boolean;
  /** Where the piece `id` is drawn now. */
  spot: (id: string) => Spot | undefined;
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

const tiltOf = (s: State) =>
  s.held
    ? Math.min(HIGHEST, Math.max(LOWEST, s.held.tilt + s.held.down))
    : lerp(s.tiltFrom, s.tilt, easeOut(s.f));

const isBusy = (s: State) => s.f < 1 || s.track.todo.length > 0;

const pass = (s: State, ms: number) => {
  s.f = Math.min(1, s.f + ms / TURN_MS);
  s.track = advance(s.track, ms);
};

/**
 * Hand in where every moving piece belongs now; the clock takes it there from
 * where the picture is. With reduced motion it is there at once.
 */
export function useIsoClock(pieces: Record<string, Moving> = {}): Clock {
  const [, draw] = useState(0);
  const ref = useRef<State>(undefined);
  ref.current ??= {
    goal: HOME_ANGLE,
    from: HOME_ANGLE,
    tilt: CAMERA,
    tiltFrom: CAMERA,
    f: 1,
    track: { at: {}, todo: [], ms: 0 },
  };
  const state = ref.current;
  const angle = angleOf(state);
  const tilt = tiltOf(state);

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
    state.tiltFrom = tiltOf(state);
    state.tilt = tilt;
    state.held = undefined;
    state.goal += 90 * by;
    state.f = prefersStill() ? 1 : FRAME_MS / TURN_MS;
    draw((n) => n + 1);
  };
  const lean = (by: number) =>
    go(0, TILTS[TILTS.indexOf(state.tilt) + by] ?? state.tilt);
  const drag = (by: number, down: number) => {
    const { at, tilt } = state.held ?? {
      at: angleOf(state),
      tilt: tiltOf(state),
    };
    state.held = { at, by, tilt, down };
    state.f = 1;
    draw((n) => n + 1);
  };
  const drop = () => {
    if (!state.held) return 0;
    const by = quartersOf(angleOf(state) - state.goal, state.held.by);
    go(by, restOf(tiltOf(state)));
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
    isHeld: () => state.held !== undefined,
    spot: (id) => shown(state.track, id, pieces[id]?.room ?? 0),
  };
}
