import { useEffect, useRef, useState } from "preact/hooks";
import type { Board, State } from "../../core/picture.ts";
import { addMessages, useT } from "../i18n";
import type { ViewProps } from "../types/registry";
import { toast } from "../ui/Toast";
import { useReplay } from "./replay";
import {
  fits,
  isSolved,
  movesOf,
  nextHint,
  reviewTurns,
  stateAfter,
  type Turn,
} from "./turns.ts";

// The play of a board to make look like a picture, for the views whose turns
// shuffle its colors: the turns made so far are the one source of truth, and
// undo, reset, hints, the review and admin's solution all go through them.
// The view draws the board and reads the pointer and the keys.

addMessages({
  en: {
    "turns.back": "Too many moves by now, so the hint went back to the start.",
    "turns.full": "Too many moves by now. Undo some, or reset.",
    "tile.a": "circle",
    "tile.b": "diamond",
    "tile.c": "triangle",
    "tile.even": "cross",
    "tile.row": "row {row}: {cells}",
  },
  vi: {
    "turns.back": "Đã đi quá nhiều lượt, nên gợi ý quay về lúc đầu.",
    "turns.full": "Đã đi quá nhiều lượt. Hãy hoàn tác bớt hoặc làm lại.",
    "tile.a": "tròn",
    "tile.b": "thoi",
    "tile.c": "tam giác",
    "tile.even": "chữ thập",
    "tile.row": "hàng {row}: {cells}",
  },
});

/** One move of admin's solution, played back (ms). */
const SOLUTION_MS = 800;

/** What is on its way to its place: from how far off, in moves, and a count
 * that starts the animation again. */
export type Flight = { on: string; from: number; n: number };

export function useTurns(
  b: Board,
  props: ViewProps,
  {
    drop,
    onReset,
    even,
  }: {
    /** Lets go of a drag: something else moves the board. */
    drop: () => void;
    onReset: () => void;
    /** The board's tiles turn (tiles.tsx). */
    even?: boolean;
  },
) {
  const { mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const t = useT();
  const review = mode === "review";
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    review ? reviewTurns(b, submission) : [],
  );
  const turnsRef = useRef(turns);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [hinted, setHinted] = useState<{ on: string; n: number } | null>(null);
  const count = useRef(0);
  const [left, play] = useReplay(SOLUTION_MS, revealed ? turns.length : 0);

  const ended = () => review || solvedRef.current;
  const fly = (on: string, from: number) =>
    setFlight({ on, from, n: ++count.current });
  /** Ends what still moves or shows. */
  const calm = () => {
    setFlight(null);
    setHinted(null);
  };
  const show = (next: readonly Turn[]) => {
    turnsRef.current = next;
    setTurns(next);
    calm();
  };

  /** One turn on; it comes from `from` moves off its new place. */
  const go = (turn: Turn, from = -turn.by): boolean => {
    const next = [...turnsRef.current, turn];
    if (!fits(next)) {
      toast(t("turns.full"));
      return false;
    }
    show(next);
    fly(turn.on, from);
    if (!isSolved(b, next)) return true;
    if (onSubmit({ moves: movesOf(next) }).ok) {
      solvedRef.current = true;
      setSolved(true);
    } else setShake(true);
    return true;
  };

  const undo = () => {
    const last = turnsRef.current.at(-1);
    if (ended() || !last) return;
    show(turnsRef.current.slice(0, -1));
    fly(last.on, last.by);
  };

  // Review shows the end with no input; admin's solution plays the moves,
  // over and over. After the player's own last move the board is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    drop();
    const past = reviewTurns(b, submission);
    show(past);
    if (revealed) play(past.length);
  }, [review, b, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    drop();
    play(0);
    solvedRef.current = false;
    setSolved(false);
    setShake(false);
    show([]);
    onReset();
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    drop();
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    drop();
    const hint = nextHint(b, turnsRef.current);
    const turn = hint.turns[turnsRef.current.length];
    if (hint.kind === "back") {
      show([]);
      toast(t("turns.back"));
    } else if (turn) {
      go(turn);
      setHinted({ on: turn.on, n: count.current });
    }
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && turns.length > 0);
  }, [turns, review, solved, onCanUndo]);

  const shown = turns.slice(0, Math.max(0, turns.length - left));
  // Admin's solution: the move just shown goes like the player's own.
  const last = shown.at(-1);
  const going: Flight | null =
    review && revealed
      ? last
        ? { on: last.on, from: -last.by, n: shown.length }
        : null
      : flight;
  const s: State = stateAfter(b, shown);
  const { n } = b;
  return {
    /** The board to draw, and what of it is on its way. */
    s,
    going,
    /** A board in words, row by row. */
    words: (state: State) =>
      Array.from({ length: n }, (_, y) =>
        t("tile.row", {
          row: String(y + 1),
          cells: [...state.slice(y * n, y * n + n)]
            .map((c) =>
              t(
                c === "c" && even
                  ? "tile.even"
                  : `tile.${c as "a" | "b" | "c"}`,
              ),
            )
            .join(", "),
        }),
      ).join("; "),
    hinted,
    review,
    shake: {
      class: shake ? " anim-shake" : "",
      onAnimationEnd: (e: AnimationEvent) => {
        if (e.animationName === "shake") setShake(false);
      },
    },
    ended,
    calm,
    go,
    fly,
    undo,
  };
}
