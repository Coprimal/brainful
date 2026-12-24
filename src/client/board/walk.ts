import type { RefObject } from "preact";
import { useRef } from "preact/hooks";
import { type Point, useBoardPointer } from "./pointer";
import {
  adjacentDir,
  DELTA,
  type Dir,
  followDirs,
  swipeDir,
  target,
} from "./steps";

// The walking gesture, shared by the boards that walk a piece one cell at a
// time: a drag from the piece leads it toward the finger; a swipe from
// anywhere else is one step (a step per cell of travel once it lasts as a
// drag); a tap on a neighbour cell steps onto it.

/** A swipe that started off the piece: one step once it moved this far
 * (cells) while the finger is down, or the smaller FLICK_CELLS on release. */
const SWIPE_CELLS = 0.6;
const FLICK_CELLS = 0.25;
/** A swipe still going after this long (ms) is a drag: one more step per
 * cell of travel. A quick swipe ends sooner, so it stays one step. */
const DRAG_MS = 200;

/** One pointer gesture: `follow` began on the piece (it walks toward the
 * finger), `swipe` began anywhere else (one step, a step per cell of travel
 * once it lasts as a drag, or a tap on a neighbour). */
type Gesture = {
  mode: "follow" | "swipe";
  kind: string;
  down: number;
  t0: number;
  /** Where the swipe's travel counts from (moves on with each step). */
  from: Point | null;
  last: Point | null;
  stepped: boolean;
  /** The cell this drag bumped into already (bumped once per cell). */
  bumped: number;
};

/** What a step did: walked, refused with a bump to show, or just refused. */
export type StepResult = "moved" | "bump" | "no";

export type WalkOptions = {
  w: number;
  h: number;
  enabled: boolean;
  /** The piece's cell right now (read from a ref, never a stale render). */
  at(): number;
  /** True once solved: the gesture stops there. */
  done(): boolean;
  /**
   * Take one step. `aside` marks a drag's second choice, taken only because
   * the way straight to the finger is shut.
   */
  step(dir: Dir, aside: boolean): StepResult;
  /** Show the bump of a step that answered "bump". */
  bump?(dir: Dir, kind: string): void;
  /** Room around the grid in cell units (see useBoardPointer). */
  pad?: number;
  /** Whether a press on cell i takes hold of the piece, not only one on it. */
  holds?(i: number): boolean;
  /** Take a held piece to the finger by a way of its own; false: step there. */
  lead?(p: Point): boolean;
  /** The finger while it holds the piece, each frame; null once it let go. */
  track?(p: Point | null): void;
  /** A tap on cell i, instead of a step onto a neighbour. */
  tap?(i: number): void;
};

/** Attaches the gesture; the returned function drops a running one (Reset). */
export function useWalk(
  rootRef: RefObject<Element>,
  opts: WalkOptions,
): () => void {
  const { w, h, at, done, step } = opts;
  const bump = (dir: Dir, kind: string) => opts.bump?.(dir, kind);
  const gesture = useRef<Gesture | null>(null);

  /** A drag from the piece: step toward the finger, one cell at a time,
   * until it is under the finger or something stops it. */
  const follow = (g: Gesture, p: Point) => {
    if (opts.lead?.(p)) return;
    for (let n = 0; n < w + h; n++) {
      const from = at();
      const dirs = followDirs([from % w, Math.floor(from / w)], p);
      if (dirs.length === 0) {
        g.bumped = -1;
        return;
      }
      let shut: Dir | null = null;
      let moved = false;
      for (const d of dirs) {
        const r = step(d, d !== dirs[0]);
        if (r === "moved") {
          moved = true;
          break;
        }
        if (r === "bump" && !shut) shut = d;
      }
      if (moved) continue;
      if (shut) {
        const cell = target(w, h, from, shut);
        if (g.bumped !== cell) bump(shut, g.kind);
        g.bumped = cell;
      }
      return;
    }
  };

  /** One step `dir` of a drag; a shut cell is bumped once per drag. */
  const dragStep = (g: Gesture, dir: Dir) => {
    const from = at();
    if (step(dir, false) !== "bump") {
      g.bumped = -1;
      return;
    }
    const cell = target(w, h, from, dir);
    if (g.bumped !== cell) bump(dir, g.kind);
    g.bumped = cell;
  };

  /** A swipe from anywhere: one step past SWIPE_CELLS; held past DRAG_MS,
   * one more per cell of travel (counted afresh after each step, the other
   * axis's drift dropped, so a turn reads as a turn). */
  const swipe = (g: Gesture, p: Point) => {
    for (let n = 0; n < w + h; n++) {
      const from = g.from ?? p;
      if (g.stepped && performance.now() - g.t0 < DRAG_MS) return;
      const min = g.stepped ? 1 : SWIPE_CELLS;
      const d = swipeDir(p.x - from.x, p.y - from.y, min);
      if (!d) return;
      const [ux, uy] = DELTA[d];
      g.from = ux
        ? { x: from.x + ux * min, y: p.y }
        : { x: p.x, y: from.y + uy * min };
      g.stepped = true;
      dragStep(g, d);
      if (done()) return;
    }
  };

  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: opts.enabled,
    pad: opts.pad,
    onDown: (c, kind) => {
      gesture.current = null;
      if (done()) return;
      const i = c.y * w + c.x;
      gesture.current = {
        mode: i === at() || opts.holds?.(i) ? "follow" : "swipe",
        kind,
        down: i,
        t0: performance.now(),
        from: null,
        last: null,
        stepped: false,
        bumped: -1,
      };
    },
    onTrack: (p) => {
      const g = gesture.current;
      if (!g) return;
      g.from ??= p;
      g.last = p;
      if (g.mode === "follow") {
        follow(g, p);
        opts.track?.(p);
      } else swipe(g, p);
    },
    onUp: (tap) => {
      const g = gesture.current;
      gesture.current = null;
      if (g?.mode === "follow") {
        opts.track?.(null);
        // Up again before any frame saw it: such a short press is a tap.
        if (tap && !g.last) opts.tap?.(g.down);
      }
      if (!g || g.mode === "follow" || g.stepped) return;
      if (tap && opts.tap) return opts.tap(g.down);
      let d: Dir | null = null;
      if (tap) d = adjacentDir(w, h, at(), g.down);
      else if (g.from && g.last)
        d = swipeDir(g.last.x - g.from.x, g.last.y - g.from.y, FLICK_CELLS);
      if (d && step(d, false) === "bump") bump(d, g.kind);
    },
  });

  return () => {
    gesture.current = null;
  };
}
