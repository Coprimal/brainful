import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  boardOf,
  check,
  isSolved,
  MAX_MOVES,
} from "../../../core/types/slide-sim.ts";
import { Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardPointer } from "../../board/pointer";
import { useReplay } from "../../board/replay";
import { boardSize } from "../../board/size";
import { dirOfKey } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  boardAfter,
  createHints,
  reviewMoves,
  runBy,
  runTo,
  type SlideData,
  type Turn,
  widthOf,
} from "./logic.ts";
import { At, Tile, Tray } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "slide.board":
      "Sliding tiles board. Arrow keys or W, A, S, D slide a tile that way into the gap; Backspace takes it back.",
    "slide.state": "{rows}. {n} of {total} tiles in place",
    "slide.gap": "gap",
  },
  vi: {
    "slide.board":
      "Bàn Trượt số. Phím mũi tên hoặc W, A, S, D để trượt một ô theo hướng đó vào chỗ trống; Backspace để lùi lại.",
    "slide.state": "{rows}. {n} trên {total} ô đã đúng chỗ",
    "slide.gap": "trống",
  },
});

/** One move of a hint, and of admin's solution, played back (ms). */
const HINT_MS = 170;
const SOLUTION_MS = 230;

const NO_TURNS: readonly Turn[] = [];

export default function SlideView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as SlideData;
  const start = useMemo(() => boardOf(data), [data]);
  const w = widthOf(data);
  const h = data.rows.length;
  const t = useT();
  const review = mode === "review";
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    review ? [reviewMoves(data, props.submission)] : NO_TURNS,
  );
  const turnsRef = useRef(turns);
  const [shake, setShake] = useState(false);
  // The tile a tap could not slide; `n` shakes it anew.
  const [stuck, setStuck] = useState<{ tile: number; n: number } | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const moves = useMemo(() => turns.flat(), [turns]);
  // A hint's moves, and the whole solution in admin's review, are shown one by
  // one; `left` is how many of the last moves the picture holds back.
  const [left, play] = useReplay(
    props.revealed ? SOLUTION_MS : HINT_MS,
    props.revealed ? moves.length : 0,
  );

  const show = (next: readonly Turn[]) => {
    turnsRef.current = next;
    setTurns(next);
    setStuck(null);
  };
  const now = () => boardAfter(start, w, turnsRef.current.flat());

  /** Shows a longer play, and hands it in once the tiles are in order. */
  const make = (next: readonly Turn[]) => {
    show(next);
    const all = next.flat();
    if (check(data, all).ok && !onSubmit({ moves: all }).ok) setShake(true);
  };

  /** A hint still being played: the first press only shows its end, so the
   * next one meets the board the player sees. */
  const skip = (): boolean => {
    if (left > 0) play(0);
    return left > 0;
  };

  /** Slides `turn`; false when there is nothing to slide. */
  const go = (turn: Turn): boolean => {
    const room = MAX_MOVES - turnsRef.current.flat().length;
    if (turn.length === 0 || turn.length > room) return false;
    make([...turnsRef.current, turn]);
    return true;
  };

  const undo = () => {
    if (review || turnsRef.current.length === 0) return;
    play(0);
    show(turnsRef.current.slice(0, -1));
  };

  // Review shows the solved board with no input, once a last hint has played
  // out; admin's solution plays the moves from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(data, props.submission);
    show([past]);
    if (props.revealed) play(past.length);
  }, [review, data, props.submission, props.revealed]); // eslint-disable-line

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show(NO_TURNS);
    play(0);
    setShake(false);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press brings the next tile home, move by move.
  const hints = useMemo(() => createHints(data), [data]);
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || isSolved(now())) return;
    const next = hints.next(turnsRef.current);
    make(next);
    play(next.at(-1)?.length ?? 0);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && turns.length > 0);
  }, [turns, review, onCanUndo]);

  // A tile has only one way to go, so it goes at the press: a tap, or the
  // start of a swipe toward the gap.
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c, pointerType) => {
      const board = now();
      if (isSolved(board) || skip()) return;
      const at = c.y * w + c.x;
      if (go(runTo(board, w, at))) return tick(pointerType);
      const tile = board[at];
      if (tile) setStuck({ tile, n: ++count.current });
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
    const board = now();
    if (!isSolved(board) && !skip()) go(runBy(board, w, dir));
  };

  const board = useMemo(
    () => boardAfter(start, w, moves.slice(0, moves.length - left)),
    [start, w, moves, left],
  );
  const solved = isSolved(board);
  const total = board.length - 1;
  const home = board.filter((tile, i) => tile === i + 1).length;
  // What a screen reader hears: the board as it is, not each replayed step.
  const read =
    left > 0 || props.revealed ? "" : board.map((n) => n || t("slide.gap"));
  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);

  return (
    <div
      class={shake ? "slide anim-shake" : "slide"}
      style={{ "--slide-board-w": `${Math.round((w + 0.1) * cell)}px` }}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div
        class="slide__board"
        tabIndex={review ? undefined : 0}
        role="application"
        aria-label={t("slide.board")}
        onKeyDown={onKeyDown}
      >
        <Grid w={w} h={h} rootRef={rootRef}>
          <Tray w={w} h={h} />
          {/* By the tile's number, so each one glides to its new cell */}
          {Array.from({ length: total }, (_, k) => {
            const i = board.indexOf(k + 1);
            const no = stuck?.tile === k + 1;
            return (
              <At key={k} i={i} w={w}>
                <g
                  key={no ? stuck.n : 0}
                  class={`slide__tile${no ? " is-stuck" : ""}${solved ? " is-solved" : ""}`}
                  style={{ "--i": String((i % w) + Math.floor(i / w)) }}
                >
                  <Tile n={k + 1} home={i === k} />
                </g>
              </At>
            );
          })}
        </Grid>
      </div>
      <span class="sr-only" aria-live="polite">
        {read &&
          t("slide.state", {
            rows: data.rows
              .map((_, y) => read.slice(y * w, y * w + w).join(" "))
              .join(", "),
            n: String(home),
            total: String(total),
          })}
      </span>
    </div>
  );
}
