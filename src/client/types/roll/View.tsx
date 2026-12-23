import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type Board,
  isSolved,
  parseBoard,
  startOf,
} from "../../../core/types/roll-sim.ts";
import { Grid } from "../../board/Grid";
import { useReplay } from "../../board/replay";
import { BOARD_MAX } from "../../board/size";
import { type Dir, dirOfKey } from "../../board/steps";
import { WallBlocks } from "../../board/WallBlocks";
import { type StepResult, useWalk } from "../../board/walk";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { hintDir, reviewMoves, roll, type State, stateOf } from "./logic.ts";
import { At, Chip, Die, Mark } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "roll.board":
      "Rolling Die board. Arrow keys or W, A, S, D roll the die one cell; Backspace takes it back.",
    "roll.die":
      "{top} on top, {north} up, {south} down, {west} left, {east} right. {n} of {total} marks met.",
  },
  vi: {
    "roll.board":
      "Bàn Lăn xúc xắc. Phím mũi tên hoặc W, A, S, D để lăn xúc xắc một ô; Backspace để lùi lại.",
    "roll.die":
      "Mặt trên {top}, phía trên {north}, phía dưới {south}, bên trái {west}, bên phải {east}. Đã đạt {n} trên {total} ô đánh dấu.",
  },
});

/** One roll of admin's solution, played back (ms). */
const SOLUTION_MS = 700;
/** A cell (px): larger than other boards', for the numbers on the sides. */
const CELL_PX = 80;

export default function RollView(props: ViewProps) {
  const board = useMemo(() => parseBoard(props.level.data), [props.level.data]);
  return board ? <RollBoard {...props} board={board} /> : null;
}

function RollBoard(props: ViewProps & { board: Board }) {
  const { board, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const { w, h } = board;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(board, props.submission) : "",
  );
  const movesRef = useRef(moves);
  const stateRef = useRef<State>(stateOf(board, moves));
  const [shake, setShake] = useState(false);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // Admin's solution is shown roll by roll; `left` is how many of the last
  // moves the picture holds back.
  const [left, play] = useReplay(
    SOLUTION_MS,
    props.revealed ? moves.length : 0,
  );

  const show = (next: string, state = stateOf(board, next)) => {
    movesRef.current = next;
    stateRef.current = state;
    setMoves(next);
  };
  const solved = () => isSolved(stateRef.current);

  const apply = (dir: Dir): StepResult => {
    if (review || solved()) return "no";
    const next = roll(board, movesRef.current, stateRef.current, dir);
    if (!next) return "no";
    show(next.moves, next.state);
    return "moved";
  };

  const undo = () => {
    if (review || movesRef.current.length === 0) return;
    show(movesRef.current.slice(0, -1));
  };

  useEffect(() => {
    if (review || moves === "" || !solved()) return;
    if (!onSubmit({ moves }).ok) setShake(true);
  }, [moves]); // eslint-disable-line

  // Review shows the solved board with no input; admin's solution plays the
  // moves from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(board, props.submission);
    show(past);
    play(props.revealed ? past.length : 0);
  }, [review, board, props.submission, props.revealed]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show("", startOf(board));
    play(0);
    setShake(false);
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

  // Each Hint press makes the next roll of a shortest way from here.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved()) return;
    const dir = hintDir(board, stateRef.current);
    if (dir) apply(dir);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  const dropGesture = useWalk(rootRef, {
    w,
    h,
    enabled: !review,
    at: () => stateRef.current.at,
    done: solved,
    step: apply,
    bump: () => {},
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
    apply(dir);
  };

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const { at, die, met } = useMemo(() => stateOf(board, shown), [board, shown]);
  const under = board.marks.findIndex((m) => m.at === at);
  const mark = board.marks[under];
  const cell = Math.min(CELL_PX, BOARD_MAX / Math.max(w, h));

  return (
    <div
      class={shake ? "roll anim-shake" : "roll"}
      style={{ "--roll-board-w": `${Math.round((w + 0.1) * cell)}px` }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="roll__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("roll.board")}
        onKeyDown={onKeyDown}
      >
        <Grid w={w} h={h} cellMax={cell} rootRef={rootRef}>
          <WallBlocks board={board} />
          {board.marks.map((m, k) => (
            <g
              key={m.at}
              transform={`translate(${m.at % w} ${Math.floor(m.at / w)})`}
            >
              <Mark n={m.n} met={met[k] ?? false} />
            </g>
          ))}
          <At i={at} w={w}>
            <Die die={die} />
            {mark && <Chip key={at} n={mark.n} met={met[under] ?? false} />}
          </At>
        </Grid>
      </div>
      <span class="sr-only" aria-live="polite">
        {t("roll.die", {
          top: String(die.top),
          north: String(die.north),
          south: String(7 - die.north),
          east: String(die.east),
          west: String(7 - die.east),
          n: String(met.filter(Boolean).length),
          total: String(met.length),
        })}
      </span>
    </div>
  );
}
