import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type Maze, parseMaze } from "../../../core/types/maze-sim.ts";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { PathLayer } from "../../board/PathLayer";
import { boardSize } from "../../board/size";
import { DELTA, type Dir, dirOfKey, target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { type StepResult, useWalk } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  displayPath,
  nextStep,
  reviewMoves,
  type State,
  stateOf,
  walk,
  walkPoints,
} from "./logic.ts";
import { KeyToken, keyClass, Pieces } from "./Shapes.tsx";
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
  const apply = (dir: Dir): StepResult => {
    if (review || solvedRef.current) return "no";
    const r = walk(maze, movesRef.current, stateRef.current, dir);
    if (!("moves" in r)) return r.reason === "door-locked" ? "bump" : "no";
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
    const i = target(w, h, stateRef.current.at, dir);
    setBumped({ i, dir, n: ++count.current });
    tick(kind);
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
    dropGesture();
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

  const dropGesture = useWalk(rootRef, {
    w,
    h,
    enabled: !review,
    at: () => stateRef.current.at,
    done: () => solvedRef.current,
    step: apply,
    bump,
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
    if (apply(dir) === "bump" && !e.repeat) bump(dir, "");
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
          <WallBlocks board={maze} />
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
