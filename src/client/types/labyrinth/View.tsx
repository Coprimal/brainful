import type { RefObject } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { PathLayer, type TailHandle } from "../../board/PathLayer";
import { tailPoint } from "../../board/pathStyle.ts";
import type { Point } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { boardSize } from "../../board/size";
import { dirOfKey } from "../../board/steps";
import { useWalk } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  apart,
  DIRS,
  hintTo,
  leadTo,
  lineTo,
  type Maze,
  mazeOf,
  reviewAt,
  stepTo,
  submissionOf,
  tapTo,
} from "./logic.ts";
import { PAD, Paper, Walls } from "./Shapes.tsx";
import "../../board/board.css";
import "./view.css";

addMessages({
  en: {
    "labyrinth.board":
      "Classic Maze board. Arrow keys or W, A, S, D draw the line; going back rubs it out; Backspace takes back the last move.",
    "labyrinth.at": "Row {row}, column {col}. Open: {open}.",
    "labyrinth.U": "up",
    "labyrinth.R": "right",
    "labyrinth.D": "down",
    "labyrinth.L": "left",
  },
  vi: {
    "labyrinth.board":
      "Bàn Mê cung cổ điển. Phím mũi tên hoặc W, A, S, D để vẽ đường đi; đi lùi thì xoá nét; Backspace để hoàn tác.",
    "labyrinth.at": "Hàng {row}, cột {col}. Lối mở: {open}.",
    "labyrinth.U": "lên",
    "labyrinth.R": "phải",
    "labyrinth.D": "xuống",
    "labyrinth.L": "trái",
  },
});

/** A hint and a tap draw their steps one after the other, this fast (ms). */
const STEP_MS = 28;
/** A press this many steps from the head of the line still takes hold of it. */
const HOLD_STEPS = 2;

export default function LabyrinthView(props: ViewProps) {
  const maze = useMemo(() => mazeOf(props.level.data), [props.level.data]);
  return maze ? <LabyrinthBoard {...props} maze={maze} /> : null;
}

function LabyrinthBoard(props: ViewProps & { maze: Maze }) {
  const { maze, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } = props;
  const { submission } = props;
  const { b } = maze;
  const { w, h } = b;
  const t = useT();
  const review = mode === "review";
  /** The cell where the line ends. */
  const [at, setAt] = useState(() =>
    review ? reviewAt(maze, submission) : b.in.cell,
  );
  const atRef = useRef(at);
  /** Where the line ended before each drag, tap, key press and hint. */
  const past = useRef<number[]>([]);
  /** The next move starts a new entry of `past`. */
  const fresh = useRef(true);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  const [holding, setHolding] = useState(false);
  const [left, play] = useReplay(STEP_MS);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The live tail: the finger in board units and the layer's handle.
  const finger = useRef<Point | null>(null);
  const tail = useRef<TailHandle | null>(null);
  /** The last change was one step of a held head: the tail already drew it. */
  const byDrag = useRef(false);

  const show = (to: number, drag = false) => {
    byDrag.current =
      drag && finger.current !== null && apart(maze, atRef.current, to) === 1;
    atRef.current = to;
    setAt(to);
    onCanUndo(!review && past.current.length > 0);
  };
  const mark = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  /** The line goes on, or back, to cell `to`; at the exit it is handed in. */
  const go = (to: number, drag = false) => {
    if (review || solvedRef.current || to === atRef.current) return;
    if (fresh.current) past.current.push(atRef.current);
    fresh.current = false;
    // A drag that came back to where it began changed nothing.
    if (drag && past.current.at(-1) === to) {
      past.current.pop();
      fresh.current = true;
    }
    play(0);
    show(to, drag);
    if (to !== b.out.cell) return;
    // Once: the ref is set before any further key repeat or drag frame.
    if (onSubmit(submissionOf(maze, to)).ok) mark(true);
    else setShake(true);
  };
  /** The same in one press, its steps drawn one after the other. */
  const goBySteps = (to: number) => {
    const more = lineTo(maze, to).length - lineTo(maze, atRef.current).length;
    fresh.current = true;
    go(to);
    if (more > 1) play(more - 1);
  };

  const undo = () => {
    const last = past.current.pop();
    if (review || solvedRef.current || last === undefined) return;
    fresh.current = true;
    play(0);
    show(last);
  };

  const paintTail = () => {
    const p = finger.current;
    if (!p || solvedRef.current) return;
    const xy = (i: number): [number, number] => [i % w, Math.floor(i / w)];
    const line = lineTo(maze, atRef.current);
    const head = line[line.length - 1] ?? 0;
    const back = line[line.length - 2];
    const open = DIRS.map((dir) => stepTo(b, head, dir));
    tail.current?.move(
      tailPoint(
        xy(head),
        p,
        ([x, y]) => x >= 0 && x < w && open.includes(y * w + x),
        back === undefined ? undefined : xy(back),
      ),
    );
  };
  // After each step, redraw the tail from the new head before paint.
  useLayoutEffect(paintTail, [at]);

  const dropGesture = useWalk(rootRef, {
    w,
    h,
    pad: PAD,
    enabled: !review,
    at: () => atRef.current,
    done: () => solvedRef.current,
    holds: (i) => apart(maze, atRef.current, i) <= HOLD_STEPS,
    lead: (p) => {
      const to = leadTo(maze, atRef.current, p);
      if (to === null) return false;
      go(to, true);
      return true;
    },
    step: (dir) => {
      const to = stepTo(b, atRef.current, dir);
      if (to < 0 || solvedRef.current) return "no";
      go(to, true);
      return "moved";
    },
    track: (p) => {
      finger.current = solvedRef.current ? null : p;
      setHolding(finger.current !== null);
      if (finger.current) paintTail();
      else tail.current?.release();
    },
    tap: (i) => {
      const to = tapTo(maze, atRef.current, i);
      if (to !== null) goBySteps(to);
    },
  });

  useEffect(() => {
    if (review) show(reviewAt(maze, submission));
  }, [review, maze, submission]);

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    dropGesture();
    finger.current = null;
    tail.current?.release();
    past.current = [];
    fresh.current = true;
    play(0);
    setHolding(false);
    setShake(false);
    mark(false);
    show(b.in.cell);
  }, [resetKey]);

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]);

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (!review) goBySteps(hintTo(maze, atRef.current));
  }, [hintKey]);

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
    // A held key is one press, and one Undo.
    if (!e.repeat) fresh.current = true;
    const to = stepTo(b, atRef.current, dir);
    if (to >= 0) go(to);
  };

  const cells = useMemo(
    () =>
      lineTo(maze, at).map((i): [number, number] => [i % w, Math.floor(i / w)]),
    [maze, at, w],
  );
  const { cell } = boardSize(
    w + 2 * PAD,
    h + 2 * PAD,
    Number.POSITIVE_INFINITY,
  );
  const open = DIRS.filter((dir) => stepTo(b, at, dir) >= 0);

  return (
    <div
      class={shake ? "labyrinth anim-shake" : "labyrinth"}
      data-state={review ? "review" : "play"}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="labyrinth__board"
        style={{ width: `${Math.round((w + 2 * PAD) * cell)}px` }}
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("labyrinth.board")}
        onKeyDown={onKeyDown}
        onPointerDown={() => {
          fresh.current = true;
        }}
      >
        <svg
          ref={rootRef}
          class="bf-grid"
          viewBox={`${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}`}
          aria-hidden="true"
          focusable="false"
        >
          <Paper b={b} />
          <PathLayer
            cells={cells.slice(0, cells.length - left)}
            animate={!review}
            // The color runs over a line of usual length, not the whole board.
            total={Math.round((w * h) / 2)}
            active={holding}
            sheen={solved && left === 0}
            instant={byDrag.current}
            tailRef={review ? undefined : tail}
          />
          <Walls b={b} />
        </svg>
      </div>
      {!review && (
        <span class="sr-only" aria-live="polite">
          {t("labyrinth.at", {
            row: `${Math.floor(at / w) + 1}`,
            col: `${(at % w) + 1}`,
            open: open.map((dir) => t(`labyrinth.${dir}`)).join(", "),
          })}
        </span>
      )}
    </div>
  );
}
