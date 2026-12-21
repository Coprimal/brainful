import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type Maze, parseMaze } from "../../../core/types/maze-sim.ts";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { PathLayer } from "../../board/PathLayer";
import { type Point, useBoardPointer } from "../../board/pointer";
import { boardSize } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  adjacentDir,
  type Dir,
  dirOfKey,
  displayPath,
  followDirs,
  nextStep,
  reviewMoves,
  type State,
  stateOf,
  swipeDir,
  target,
  walk,
  walkPoints,
} from "./logic.ts";
import { KeyToken, keyClass, Pieces, Walls } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "maze.board":
      "Maze board. Arrow keys or W, A, S, D walk one step; Backspace takes it back.",
    "maze.keys": "Keys",
    "maze.held": "{n} of {total} keys held",
  },
  vi: {
    "maze.board":
      "Bàn Mê cung. Phím mũi tên hoặc W, A, S, D để đi từng bước; Backspace để lùi lại.",
    "maze.keys": "Chìa khóa",
    "maze.held": "Đã lấy {n} trên {total} chìa khóa",
  },
});

/** A swipe that started off the walker: one step once it moved this far
 * (cells) while the finger is down, or the smaller FLICK_CELLS on release. */
const SWIPE_CELLS = 0.6;
const FLICK_CELLS = 0.25;
/** A swipe still going after this long (ms) is a drag: one more step per
 * cell of travel. A quick swipe ends sooner, so it stays one step. */
const DRAG_MS = 200;

const DELTA: Record<Dir, [number, number]> = {
  U: [0, -1],
  D: [0, 1],
  L: [-1, 0],
  R: [1, 0],
};

/** One pointer gesture: `follow` began on the walker (it walks toward the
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
  /** The locked door this drag bumped already (bumped once per door). */
  bumped: number;
};
// Keyed one-shot animations: the hint pulse, a bump into a locked door.
type Shot = { i: number; n: number };
type Bump = Shot & { dir: Dir };

export default function MazeView(props: ViewProps) {
  const maze = useMemo(() => parseMaze(props.level.data), [props.level.data]);
  return maze ? <MazeBoard {...props} maze={maze} /> : null;
}

function MazeBoard(props: ViewProps & { maze: Maze }) {
  const { maze, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } = props;
  const { w, h } = maze;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(maze, props.submission) : "",
  );
  const movesRef = useRef(moves);
  const stateRef = useRef<State>(stateOf(maze, moves));
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [hinted, setHinted] = useState<Shot | null>(null);
  const [bumped, setBumped] = useState<Bump | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const gesture = useRef<Gesture | null>(null);

  const show = (next: string, state?: State) => {
    movesRef.current = next;
    stateRef.current = state ?? stateOf(maze, next);
    setMoves(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  /** One step: walked, refused by a locked door, or refused (wall, edge). */
  const apply = (dir: Dir): "moved" | "door" | "no" => {
    if (review || solvedRef.current) return "no";
    const r = walk(maze, movesRef.current, stateRef.current, dir);
    if (!("moves" in r)) return r.reason === "door-locked" ? "door" : "no";
    show(r.moves, r.state);
    setHinted(null);
    if (r.state.at === maze.exit) {
      // Once: the ref is set before any further key repeat or drag frame.
      if (onSubmit({ moves: r.moves }).ok) markSolved(true);
      else setShake(true);
    }
    return "moved";
  };

  /** The walker leans toward a locked door and springs back; it shakes. */
  const bump = (dir: Dir, kind: string) => {
    const i = target(maze, stateRef.current.at, dir);
    setBumped({ i, dir, n: ++count.current });
    tick(kind);
  };

  const move = (dir: Dir, kind = "") => {
    const r = apply(dir);
    if (r === "door") bump(dir, kind);
    return r;
  };

  const undo = () => {
    if (review || movesRef.current.length === 0) return;
    show(movesRef.current.slice(0, -1));
    setHinted(null);
  };

  // Review shows the solved walk with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) show(reviewMoves(maze, props.submission));
  }, [review, maze, props.submission]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show("");
    setShake(false);
    markSolved(false);
    setHinted(null);
    setBumped(null);
    gesture.current = null;
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press takes one step of a shortest way out and marks the cell.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    const dir = nextStep(maze, stateRef.current);
    if (!dir || apply(dir) !== "moved") return;
    setHinted({ i: stateRef.current.at, n: ++count.current });
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  /** A drag from the walker: step toward the finger, one cell at a time,
   * until it is under the finger or a wall stops it. */
  const follow = (g: Gesture, p: Point) => {
    for (let n = 0; n < w + h; n++) {
      const at = stateRef.current.at;
      const dirs = followDirs([at % w, Math.floor(at / w)], p);
      if (dirs.length === 0) {
        g.bumped = -1;
        return;
      }
      let locked: Dir | null = null;
      let moved = false;
      for (const d of dirs) {
        const r = apply(d);
        if (r === "moved") {
          moved = true;
          break;
        }
        if (r === "door" && !locked) locked = d;
      }
      if (moved) continue;
      if (locked) {
        const door = target(maze, at, locked);
        if (g.bumped !== door) bump(locked, g.kind);
        g.bumped = door;
      }
      return;
    }
  };

  /** One step `dir` of a drag; a locked door is bumped once per drag. */
  const dragStep = (g: Gesture, dir: Dir) => {
    const at = stateRef.current.at;
    const r = apply(dir);
    if (r !== "door") {
      g.bumped = -1;
      return;
    }
    const door = target(maze, at, dir);
    if (g.bumped !== door) bump(dir, g.kind);
    g.bumped = door;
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
      if (solvedRef.current) return;
    }
  };

  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c, kind) => {
      gesture.current = null;
      if (solvedRef.current) return;
      const i = c.y * w + c.x;
      gesture.current = {
        mode: i === stateRef.current.at ? "follow" : "swipe",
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
      if (g.mode === "follow") follow(g, p);
      else swipe(g, p);
    },
    onUp: (tap) => {
      const g = gesture.current;
      gesture.current = null;
      if (!g || g.mode === "follow" || g.stepped) return;
      if (tap) {
        const d = adjacentDir(maze, stateRef.current.at, g.down);
        if (d) move(d, g.kind);
        return;
      }
      if (!g.from || !g.last) return;
      const d = swipeDir(g.last.x - g.from.x, g.last.y - g.from.y, FLICK_CELLS);
      if (d) move(d, g.kind);
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      undo();
      return;
    }
    const dir = dirOfKey(e.key);
    if (!dir) return;
    e.preventDefault();
    // A held arrow into a locked door bumps once, not at every repeat.
    if (apply(dir) === "door" && !e.repeat) bump(dir, "");
  };

  const state = useMemo(() => stateOf(maze, moves), [maze, moves]);
  const path = useMemo(() => displayPath(maze, moves), [maze, moves]);
  const open = useMemo(() => maze.walls.filter((x) => !x).length, [maze]);
  const keys = useMemo(
    () => maze.key.filter((k) => k >= 0).sort((a, b) => a - b),
    [maze],
  );
  const held = keys.filter((k) => (state.held & (1 << k)) !== 0).length;

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  const boardW = Math.round((w + 0.1) * cell);
  const wx = (state.at % w) + 0.5;
  const wy = Math.floor(state.at / w) + 0.5;
  const [nx, ny] = bumped ? DELTA[bumped.dir] : [0, 0];

  return (
    <div
      class={shake ? "maze anim-shake" : "maze"}
      data-state={review ? "review" : "play"}
      style={{ "--maze-board-w": `${boardW}px` }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="maze__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("maze.board")}
        onKeyDown={onKeyDown}
      >
        <Grid w={w} h={h} rootRef={rootRef}>
          <Walls maze={maze} />
          <Pieces
            maze={maze}
            held={props.revealed ? 0 : state.held}
            shake={bumped}
            solved={solved}
          />
          {props.revealed && (
            <polyline class="maze__walk" points={walkPoints(maze, moves)} />
          )}
          <PathLayer
            cells={path}
            animate={!review}
            total={open}
            sheen={solved}
          />
          {hinted && !review && (
            <circle
              key={hinted.n}
              class="maze__hint"
              cx={(hinted.i % w) + 0.5}
              cy={Math.floor(hinted.i / w) + 0.5}
              r={0.42}
            />
          )}
          <g
            class="maze-walker"
            style={{ transform: `translate(${wx}px, ${wy}px)` }}
          >
            <g
              key={bumped?.n ?? 0}
              class={bumped ? "maze-walker__nudge is-on" : "maze-walker__nudge"}
              style={{ "--nx": String(nx), "--ny": String(ny) }}
            >
              <circle class="maze-walker__halo" r={0.42} />
              <circle class="maze-walker__dot" r={0.28} />
            </g>
          </g>
        </Grid>
      </div>
      {keys.length > 0 && (
        <div class="maze__held">
          <span class="maze__held-label" aria-hidden="true">
            {t("maze.keys")}
          </span>
          <span class="maze__sr" aria-live="polite">
            {t("maze.held", { n: String(held), total: String(keys.length) })}
          </span>
          {keys.map((k) => (
            <span
              key={k}
              class={`maze__slot ${keyClass(k)}`}
              aria-hidden="true"
            >
              <svg viewBox="0 0 1 1" aria-hidden="true" focusable="false">
                <circle class="maze__slot-empty" cx={0.5} cy={0.5} r={0.4} />
                <g
                  class={
                    state.held & (1 << k)
                      ? "maze__slot-key is-held"
                      : "maze__slot-key"
                  }
                >
                  <KeyToken k={k} />
                </g>
              </svg>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
