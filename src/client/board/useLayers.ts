import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { isSolved } from "../../core/layers.ts";
import { prefersStill } from "../help/script.ts";
import { addMessages, useT } from "../i18n";
import type { ViewProps } from "../types/registry";
import { toast } from "../ui/Toast";
import type { Spin } from "./LayerSolid";
import {
  fits,
  hintOf,
  type Puzzle,
  reviewTurns,
  shortened,
  stateAfter,
} from "./layerPlay.ts";
import { useReplay } from "./replay";
import type { Turn } from "./turns.ts";

// The play of a solid whose layers turn: the turns made so far are the one
// source of truth, and undo, reset, hints, the review and admin's solution
// all go through them. LayerBoard draws it and reads the pointer and the keys.

addMessages({
  en: {
    "layers.back": "Too many turns by now, so the hint went back to the start.",
    "layers.full": "Too many turns by now. Undo some, or reset.",
  },
  vi: {
    "layers.back": "Đã xoay quá nhiều lượt, nên gợi ý quay về lúc đầu.",
    "layers.full": "Đã xoay quá nhiều lượt. Hãy hoàn tác bớt hoặc làm lại.",
  },
});

/** One turn of the player's, and one that is shown: a hint, the solution (ms). */
const TURN_MS = 180;
const SHOW_MS = 480;
/** From one turn of the solution to the next (ms). */
const REPLAY_MS = 950;

const easeOut = (f: number) => 1 - (1 - f) ** 3;

/** A layer that goes to where it belongs, frame by frame; `null`: all rest. */
function useSpin() {
  const [spin, setSpin] = useState<Spin | null>(null);
  const frame = useRef(0);
  const stop = () => cancelAnimationFrame(frame.current);
  useEffect(() => stop, []);
  const rest = () => {
    stop();
    setSpin(null);
  };
  return {
    spin,
    rest,
    /** Follows a finger. */
    hold: (next: Spin) => {
      stop();
      setSpin(next);
    },
    /** From `by` degrees off to its place. */
    fly: (from: Spin, ms: number) => {
      stop();
      if (prefersStill() || from.by === 0) {
        setSpin(null);
        return;
      }
      setSpin(from);
      let start = 0;
      const step = (now: number) => {
        start ||= now;
        const f = Math.min(1, (now - start) / ms);
        if (f === 1) {
          setSpin(null);
          return;
        }
        setSpin({ ...from, by: from.by * (1 - easeOut(f)) });
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
  };
}

export function useLayers(
  puzzle: Puzzle,
  /** Degrees to one turn. */
  step: number,
  props: ViewProps,
  /** Lets go of a drag: something else moves the solid. */
  drop: () => void,
) {
  const { mode, submission, revealed, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const t = useT();
  const review = mode === "review";
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    review ? reviewTurns(puzzle, submission) : [],
  );
  const turnsRef = useRef(turns);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [hinted, setHinted] = useState<Turn | null>(null);
  /** The last change took a turn back. */
  const [isUndone, setIsUndone] = useState(false);
  const { spin, rest, hold, fly } = useSpin();
  const [left, play] = useReplay(REPLAY_MS, revealed ? turns.length : 0);
  /** The way home a hint found, and from which position. */
  const known = useRef<{ s: string; way: ReturnType<Puzzle["wayHome"]> }>(null);

  const ended = () => review || solvedRef.current;
  const show = (next: readonly Turn[], isBack = false) => {
    // Whatever changed it: a layer in the hand is no longer the same.
    drop();
    turnsRef.current = next;
    setIsUndone(isBack);
    setTurns(next);
    setHinted(null);
    rest();
  };

  /** One go of so many turns; it comes from `from` degrees off its new place. */
  const go = (turn: Turn, from = -turn.by * step, ms = TURN_MS): boolean => {
    const next = [...turnsRef.current, turn];
    if (!fits(next)) {
      toast(t("layers.full"));
      rest();
      return false;
    }
    show(next);
    fly({ grip: turn.on, by: from }, ms);
    if (
      isSolved(puzzle.solid, stateAfter(puzzle, next)) &&
      onSubmit({ moves: shortened(next) }).ok
    ) {
      solvedRef.current = true;
      setSolved(true);
    }
    return true;
  };

  const undo = () => {
    const last = turnsRef.current.at(-1);
    if (ended() || !last) return;
    show(turnsRef.current.slice(0, -1), true);
    fly({ grip: last.on, by: last.by * step }, TURN_MS);
  };

  const hint = () => {
    if (ended()) return;
    const s = stateAfter(puzzle, turnsRef.current);
    if (known.current?.s !== s) known.current = { s, way: puzzle.wayHome(s) };
    const { way } = known.current;
    const turn = hintOf(turnsRef.current, way);
    if (!turn) {
      show([]);
      toast(t("layers.back"));
      return;
    }
    if (!go(turn, undefined, SHOW_MS)) return;
    setHinted(turn);
    // What is left of a shortest way is the next one.
    if (way)
      known.current = {
        s: stateAfter(puzzle, turnsRef.current),
        way: way.slice(1),
      };
  };

  const shown = turns.slice(0, Math.max(0, turns.length - left));
  const isReplay = review && revealed;
  // Before the paint, or the end of a turn would flash up first.
  useLayoutEffect(() => {
    const last = shown.at(-1);
    if (!isReplay) return;
    if (!last) rest();
    else fly({ grip: last.on, by: -last.by * step }, SHOW_MS);
  }, [isReplay, shown.length]); // eslint-disable-line

  // Review shows the end with no input; admin's solution plays the turns,
  // over and over. After the player's own last turn the solid is there already.
  useEffect(() => {
    if (!review || solvedRef.current) return;
    const past = reviewTurns(puzzle, submission);
    show(past);
    if (revealed) play(past.length);
  }, [review, puzzle, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    play(0);
    solvedRef.current = false;
    setSolved(false);
    show([]);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (ended()) return;
    // The search may take a moment: the button shows its press first.
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(hint, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && turns.length > 0);
  }, [turns, review, solved, onCanUndo]);

  return {
    /** The position to draw, and the turn it came by. */
    s: stateAfter(puzzle, shown),
    last: shown.at(-1),
    spin,
    hinted,
    isDone: review || solved,
    isUndone,
    ended,
    go,
    undo,
    hold,
    /** Lets a held layer go back, from so many degrees. */
    letGo: (from: Spin) => fly(from, TURN_MS),
    rest,
  };
}
