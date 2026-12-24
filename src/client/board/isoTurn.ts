import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { HOME_ANGLE } from "../../core/iso.ts";
import { prefersStill } from "../help/script.ts";

// The clock of a 3D board: how far it is turned and where its moving pieces
// are, frame by frame. Everything here is projected anew each frame, so no CSS
// animation can do it.

/** Keep equal to --dur-slow and --dur-fast in motion.css. */
const TURN_MS = 320;
const STEP_MS = 160;
/** More for each step a piece climbs or falls. */
const RISE_MS = 60;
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

/** Where every moving piece is, by its id. */
export type Places = Readonly<Record<string, Spot>>;

/**
 * The pieces on their way, all in one line: a step takes every piece from one
 * picture of the board to the next, so a pushed crate never sets off before
 * its walker is there. `ms`: how long the first step has run.
 */
export type Track = { at: Places; todo: readonly Places[]; ms: number };

const same = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y && a.z === b.z;

/** How long one piece takes: more for each step up or down. */
const longOf = (a: Spot, b: Spot) =>
  same(a, b) ? 0 : STEP_MS + RISE_MS * Math.abs(b.z - a.z);

/**
 * Sends the pieces on to new places. One cell away they go there, after the
 * steps not finished yet; further (a reset), or with other pieces than before,
 * they are there at once.
 */
export function send(t: Track, to: Places): Track {
  const from = t.todo[t.todo.length - 1] ?? t.at;
  const pairs = Object.entries(to).map(([id, b]) => [from[id], b] as const);
  const isNear = ([a, b]: readonly [Spot | undefined, Spot]) =>
    a !== undefined && Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 1.001;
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
  return between(at, to, easeStep(Math.min(1, t.ms / longOf(at, to))), room);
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

export type Clock = {
  /** The angle drawn now, and the one the board turns to. */
  angle: number;
  goal: number;
  /** A quarter turn: 1 moves the front of the board to the left, -1 right. */
  turn: (by: 1 | -1) => void;
  /** The board follows a drag: `by` degrees from where it was grabbed. */
  drag: (by: number) => void;
  /** Let go: it comes to rest at a quarter; how many it went on (`turn`). */
  drop: () => number;
  isHeld: () => boolean;
  /** Where the piece `id` is drawn now. */
  spot: (id: string) => Spot | undefined;
};

/** The places a piece may take; `room`: see `between`. */
export type Moving = Spot & { room: number };

type State = {
  goal: number;
  from: number;
  /** Of the turn, 0 to 1. */
  f: number;
  track: Track;
  /** While dragged: the angle it was grabbed at, and how far since. */
  held?: { at: number; by: number };
};

const angleOf = (s: State) =>
  s.held ? s.held.at + s.held.by : lerp(s.from, s.goal, easeOut(s.f));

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
    f: 1,
    track: { at: {}, todo: [], ms: 0 },
  };
  const state = ref.current;
  const angle = angleOf(state);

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

  const turn = (by: number) => {
    state.from = angleOf(state);
    state.held = undefined;
    state.goal += 90 * by;
    state.f = prefersStill() ? 1 : FRAME_MS / TURN_MS;
    draw((n) => n + 1);
  };
  const drag = (by: number) => {
    state.held = { at: state.held?.at ?? angleOf(state), by };
    state.f = 1;
    draw((n) => n + 1);
  };
  const drop = () => {
    if (!state.held) return 0;
    const by = quartersOf(angleOf(state) - state.goal, state.held.by);
    turn(by);
    return by;
  };

  return {
    angle,
    goal: state.goal,
    turn,
    drag,
    drop,
    isHeld: () => state.held !== undefined,
    spot: (id) => shown(state.track, id, pieces[id]?.room ?? 0),
  };
}
