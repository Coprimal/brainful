import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type Maze, parseMaze, startOf } from "../../../core/types/maze-sim.ts";
import { DeadLine } from "../../board/DeadLine";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { PathLayer } from "../../board/PathLayer";
import { boardSize } from "../../board/size";
import { type Dir, dirOfKey, target } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { type StepResult, useWalk } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  displayPath,
  gateAt,
  hasClock,
  lostFrom,
  nextHint,
  reviewMoves,
  type State,
  stateOf,
  walk,
  walkPoints,
} from "./logic.ts";
import {
  type Bump,
  Clock,
  ClockMarks,
  KeyToken,
  keyClass,
  Pieces,
  Walker,
} from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "maze.board":
      "Maze board. Arrow keys or W, A, S, D walk one step; Backspace takes it back.",
    "maze.keys": "Keys",
    "maze.held": "{n} of {total} keys held",
    "maze.clock": "Clock",
    "maze.clock.at": "The clock shows {n}",
    "maze.gate.open": "Gate {label}: open",
    "maze.gate.shut": "Gate {label}: shut",
    "maze.gate.shuts": "Gate {label}: open, steps until it shuts: {n}",
    "maze.gate.opens": "Gate {label}: shut, steps until it opens: {n}",
    "maze.glass": "Hourglass: sets the clock to {n}",
    "maze.back": "No way out from there, so the hint went back a little.",
    "maze.dead": "No way to the exit from here. Undo or reset.",
  },
  vi: {
    "maze.board":
      "Bàn Mê cung. Phím mũi tên hoặc W, A, S, D để đi từng bước; Backspace để lùi lại.",
    "maze.keys": "Chìa khóa",
    "maze.held": "Đã lấy {n} trên {total} chìa khóa",
    "maze.clock": "Đồng hồ",
    "maze.clock.at": "Đồng hồ chỉ {n}",
    "maze.gate.open": "Cổng {label}: đang mở",
    "maze.gate.shut": "Cổng {label}: đang đóng",
    "maze.gate.shuts": "Cổng {label}: đang mở, còn {n} bước nữa thì đóng",
    "maze.gate.opens": "Cổng {label}: đang đóng, còn {n} bước nữa thì mở",
    "maze.glass": "Đồng hồ cát: chuyển đồng hồ thành {n}",
    "maze.back": "Từ chỗ đó hết đường ra, nên gợi ý đã lùi lại một chút.",
    "maze.dead": "Hết đường tới lối ra rồi. Hãy hoàn tác hoặc làm lại.",
  },
});

/** The hint's pulse, a one-shot animation keyed by `n`. */
type Shot = { i: number; n: number };

/** Whether there is still a way out is looked for so long after a move (ms). */
const DEAD_MS = 300;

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
  // The play after which no way leads out; every longer one is lost too.
  const [lost, setLost] = useState<string | null>(null);
  const isTimed = useMemo(() => hasClock(maze), [maze]);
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

  // Looked for once the player rests, never in a press.
  const isDead = !review && lost !== null && moves.startsWith(lost);
  useEffect(() => {
    if (!isTimed || review || isDead || moves === "") return;
    const timer = setTimeout(() => setLost(lostFrom(maze, moves)), DEAD_MS);
    return () => clearTimeout(timer);
  }, [maze, isTimed, review, isDead, moves]);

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
  const path = useMemo(() => displayPath(maze, moves), [maze, moves]);
  const open = useMemo(() => maze.walls.filter((x) => !x).length, [maze]);
  const keys = useMemo(
    () => maze.key.filter((k) => k >= 0).sort((a, b) => a - b),
    [maze],
  );
  const held = keys.filter((k) => (state.held & (1 << k)) !== 0).length;

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  const boardW = Math.round((w + 0.1) * cell);

  const gates = maze.until.flatMap(
    (_, i) => gateAt(maze, i, shown.clock) ?? [],
  );
  const glasses = maze.set.filter((n) => n >= 0);

  const slots = keys.length > 0 && (
    <div class="maze__held">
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
            held={shown.held}
            clock={shown.clock}
            turned={{ i: shown.at, n: moves.length }}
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
          <Walker w={w} at={state.at} bump={bumped} />
          {isTimed && <ClockMarks maze={maze} clock={shown.clock} />}
        </Grid>
      </div>
      {isTimed ? (
        <>
          <div class="maze__under">
            <div class="maze__clock">
              <span aria-hidden="true">{t("maze.clock")}</span>
              <span class="maze__sr" aria-live="polite">
                {t("maze.clock.at", { n: String(shown.clock) })}
              </span>
              <Clock n={shown.clock} />
            </div>
            {slots}
          </div>
          <ul class="maze__sr">
            {gates.map(({ label, isOpen, left }, i) => (
              <li key={i}>
                {left === null
                  ? t(isOpen ? "maze.gate.open" : "maze.gate.shut", { label })
                  : t(isOpen ? "maze.gate.shuts" : "maze.gate.opens", {
                      label,
                      n: String(left),
                    })}
              </li>
            ))}
            {glasses.map((n, i) => (
              <li key={`g${i}`}>{t("maze.glass", { n: String(n) })}</li>
            ))}
          </ul>
          <DeadLine text={isDead ? t("maze.dead") : null} />
        </>
      ) : (
        slots
      )}
    </div>
  );
}
