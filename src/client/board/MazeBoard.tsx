import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type Maze, startOf } from "../../core/types/maze-sim.ts";
import { addMessages, useT } from "../i18n";
import type { ViewProps } from "../types/registry";
import { toast } from "../ui/Toast";
import { Grid } from "./Grid";
import { tick } from "./haptic";
import { type Bump, KeyToken, keyClass, Pieces, Walker } from "./MazePieces";
import {
  displayPath,
  nextHint,
  reviewMoves,
  type State,
  stateOf,
  walk,
  walkPoints,
} from "./maze.ts";
import { PathLayer } from "./PathLayer";
import { boardSize, CELL_FLOOR, fitWidth } from "./size";
import { type Dir, dirOfKey, target } from "./steps";
import { WallBlocks } from "./WallBlocks";
import { type StepResult, useWalk } from "./walk";
import "./maze.css";

// The board of a walker in a maze, for Maze and Timed Gates: `useMaze` has the
// play (steps by touch and keys, undo, reset, hints, review), `MazeBoard` draws
// it, `HeldKeys` shows the keys picked up. A type hands in what it adds to the
// board and puts below it.

addMessages({
  en: {
    "maze.board":
      "{name} Arrow keys or W, A, S, D walk one step; Backspace takes it back.",
    "maze.keys": "Keys",
    "maze.held": "{n} of {total} keys held",
    "maze.back": "No way out from there, so the hint went back a little.",
  },
  vi: {
    "maze.board":
      "{name} Phím mũi tên hoặc W, A, S, D để đi từng bước; Backspace để lùi lại.",
    "maze.keys": "Chìa khóa",
    "maze.held": "Đã lấy {n} trên {total} chìa khóa",
    "maze.back": "Từ chỗ đó hết đường ra, nên gợi ý đã lùi lại một chút.",
  },
});

/** The hint's pulse, a one-shot animation keyed by `n`. */
type Shot = { i: number; n: number };

export type MazePlay = ReturnType<typeof useMaze>;

/** The play on a maze, for the props of its view. */
export function useMaze(maze: Maze, props: ViewProps) {
  const { mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } = props;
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

  /** One step: walked, refused by a door or gate, or refused (wall, edge). */
  const apply = (dir: Dir): StepResult => {
    if (review || solvedRef.current) return "no";
    const r = walk(maze, movesRef.current, stateRef.current, dir);
    if (!("moves" in r))
      return r.reason === "door-locked" || r.reason === "gate-shut"
        ? "bump"
        : "no";
    show(r.moves, r.state);
    setHinted(null);
    if (r.state.at === maze.exit) {
      // Once: the ref is set before any further key repeat or drag frame.
      if (onSubmit({ moves: r.moves }).ok) markSolved(true);
      else setShake(true);
    }
    return "moved";
  };

  /** The walker leans toward a shut door or gate and springs back; it shakes. */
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

  // Each Hint press takes one step of a shortest way out and marks the cell, or
  // goes back to where there still is one.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    const hint = nextHint(maze, movesRef.current);
    if (!hint) return;
    if ("back" in hint) {
      show(hint.back);
      setHinted(null);
      toast(t("maze.back"));
      return;
    }
    if (apply(hint.dir) !== "moved") return;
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
    // A held arrow into a shut door or gate bumps once, not at every repeat.
    if (apply(dir) === "bump" && !e.repeat) bump(dir, "");
  };

  const state = useMemo(() => stateOf(maze, moves), [maze, moves]);
  // A solution is drawn as a line on the board as it is before the walk.
  const shown = props.revealed ? startOf(maze) : state;
  return {
    maze,
    /** Every step, and the state after them. */
    moves,
    state,
    shown,
    isReview: review,
    isRevealed: props.revealed,
    solved,
    shake,
    endShake: () => setShake(false),
    bumped,
    hinted,
    rootRef,
    onKeyDown,
  };
}

/** `pieces` stand on the board like its own, `marks` are over all else. */
export function MazeBoard(props: {
  play: MazePlay;
  /** What the board is, for its label ("Maze board."). */
  name: string;
  pieces?: ComponentChildren;
  marks?: ComponentChildren;
  /** Under the board. */
  children: ComponentChildren;
}) {
  const { play, name, pieces, marks, children } = props;
  const { maze, moves, isReview, isRevealed, solved, bumped, hinted } = play;
  const { w, h } = maze;
  const t = useT();
  const path = useMemo(() => displayPath(maze, moves), [maze, moves]);
  const open = useMemo(() => maze.walls.filter((x) => !x).length, [maze]);
  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  // As wide as its Grid at any time, also when that follows the room
  const boardW = fitWidth(
    Math.round((w + 0.1) * cell),
    CELL_FLOOR * w,
    (w + 0.1) / (h + 0.1),
  );
  return (
    <div
      class={play.shake ? "maze anim-shake" : "maze"}
      data-state={isReview ? "review" : "play"}
      style={{ "--maze-board-w": boardW }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") play.endShake();
      }}
    >
      <div
        class="maze__board"
        tabIndex={isReview ? undefined : 0}
        role="application"
        aria-label={t("maze.board", { name })}
        onKeyDown={play.onKeyDown}
      >
        <Grid w={w} h={h} rootRef={play.rootRef}>
          <WallBlocks board={maze} />
          <Pieces
            maze={maze}
            held={play.shown.held}
            bump={bumped}
            solved={solved}
          />
          {pieces}
          {isRevealed && (
            <polyline class="maze__walk" points={walkPoints(maze, moves)} />
          )}
          <PathLayer
            cells={path}
            animate={!isReview}
            total={open}
            sheen={solved}
          />
          {hinted && !isReview && (
            <circle
              key={hinted.n}
              class="maze__hint"
              cx={(hinted.i % w) + 0.5}
              cy={Math.floor(hinted.i / w) + 0.5}
              r={0.42}
            />
          )}
          <Walker w={w} at={play.state.at} bump={bumped} />
          {marks}
        </Grid>
      </div>
      {children}
    </div>
  );
}

/** A slot for each key of the level, filled once it is picked up. */
export function HeldKeys({ play }: { play: MazePlay }) {
  const { maze, state } = play;
  const t = useT();
  const keys = useMemo(
    () => maze.key.filter((k) => k >= 0).sort((a, b) => a - b),
    [maze],
  );
  if (keys.length === 0) return null;
  const held = keys.filter((k) => (state.held & (1 << k)) !== 0).length;
  return (
    <div class="maze__held" dir="auto">
      <span class="maze__held-label" aria-hidden="true">
        {t("maze.keys")}
      </span>
      <span class="maze__sr" aria-live="polite">
        {t("maze.held", { n: String(held), total: String(keys.length) })}
      </span>
      {keys.map((k) => (
        <span key={k} class={`maze__slot ${keyClass(k)}`} aria-hidden="true">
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
  );
}
