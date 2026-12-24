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

/** A piece on its way: the steps it still has to go, and `f` of the first. */
export type Track = { at: Spot; todo: readonly Spot[]; f: number };

const same = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y && a.z === b.z;
const last = (t: Track) => t.todo[t.todo.length - 1] ?? t.at;

/**
 * Sends a piece on to a new spot. One cell away it goes there, after the steps
 * it has not finished; further (a reset) it is there at once.
 */
export function send(t: Track, to: Spot): Track {
  const from = last(t);
  if (same(from, to)) return t;
  if (Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > 1.001)
    return { at: to, todo: [], f: 0 };
  return { ...t, todo: [...t.todo, to] };
}

/** `ms` later; with more steps waiting it goes that much faster. */
export function advance(t: Track, ms: number): Track {
  let { at, f } = t;
  const todo = [...t.todo];
  let rest = ms;
  while (todo.length > 0 && rest > 0) {
    const to = todo[0] as Spot;
    const long = (STEP_MS + RISE_MS * Math.abs(to.z - at.z)) / todo.length;
    const left = (1 - f) * long;
    if (rest < left) {
      f += rest / long;
      break;
    }
    rest -= left;
    at = to;
    f = 0;
    todo.shift();
  }
  return { at, todo, f };
}

/** Where the piece is drawn now. */
export function shown(t: Track, room: number): Spot {
  const to = t.todo[0];
  return to ? between(t.at, to, easeStep(t.f), room) : t.at;
}

export type Clock = {
  /** The angle drawn now, and the one the board turns to. */
  angle: number;
  goal: number;
  /** A quarter turn: 1 moves the front of the board to the left, -1 right. */
  turn: (by: 1 | -1) => void;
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
  tracks: Map<string, Track>;
};

const isBusy = (s: State) =>
  s.f < 1 || [...s.tracks.values()].some((t) => t.todo.length > 0);

const pass = (s: State, ms: number) => {
  s.f = Math.min(1, s.f + ms / TURN_MS);
  for (const [id, t] of s.tracks)
    if (t.todo.length > 0) s.tracks.set(id, advance(t, ms));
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
    tracks: new Map(),
  };
  const state = ref.current;
  const angle = lerp(state.from, state.goal, easeOut(state.f));

  const still = prefersStill();
  const wasBusy = isBusy(state);
  for (const id of state.tracks.keys())
    if (!Object.hasOwn(pieces, id)) state.tracks.delete(id);
  for (const [id, { x, y, z }] of Object.entries(pieces)) {
    const t = state.tracks.get(id);
    const to = { x, y, z };
    if (!t || still) state.tracks.set(id, { at: to, todo: [], f: 0 });
    else state.tracks.set(id, send(t, to));
  }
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

  const turn = (by: 1 | -1) => {
    state.from = lerp(state.from, state.goal, easeOut(state.f));
    state.goal += 90 * by;
    state.f = prefersStill() ? 1 : FRAME_MS / TURN_MS;
    draw((n) => n + 1);
  };

  return {
    angle,
    goal: state.goal,
    turn,
    spot: (id) => {
      const t = state.tracks.get(id);
      return t && shown(t, pieces[id]?.room ?? 0);
    },
  };
}
