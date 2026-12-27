import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Dir, View } from "../../core/iso.ts";
import {
  MAX_MOVES,
  moveOf,
  type RoomGame,
  replayRoom,
} from "../../core/room.ts";
import { addMessages, useT } from "../i18n";
import { usePrefs } from "../store/prefs.ts";
import type { ViewProps } from "../types/registry";
import { toast } from "../ui/Toast";
import { useCheer } from "./Cheer";
import { DeadLine } from "./DeadLine";
import { IsoBoard } from "./IsoBoard";
import type { IsoItem } from "./IsoPicture";
import { moveMs } from "./isoTurn.ts";
import { GemPlaces } from "./RoomPieces";
import { useReplay } from "./replay";
import { createHints, reviewMoves, stateOf } from "./room.ts";
import { adjacentDir } from "./steps";

// The board of a walker in a room, for any game of core/room.ts: the play as
// one string of moves, undo, reset, hints, the look for a dead end and the
// solution played back. A type hands in its game, what it looks like, and the
// taps and keys that are more than a step.

addMessages({
  en: {
    "room.back": "No way on from there, so the hint went back a little.",
    "room.dead": "No way to finish from here. Undo or reset.",
    "room.gems": "Gems taken: {n} of {all}",
  },
  vi: {
    "room.back": "Từ chỗ đó hết đường đi, nên gợi ý đã lùi lại một chút.",
    "room.dead": "Hết đường giải rồi. Hãy hoàn tác hoặc làm lại.",
    "room.gems": "Đã lấy {n} trên {all} viên ngọc",
  },
});

/** One step of a hint, and of admin's solution, played back (ms). */
const HINT_MS = 200;
const SOLUTION_MS = 420;
/** A dead end is told so long after a move, or once a flight is over (ms). */
const DEAD_MS = 300;

/** A refused move, to be shown each time `n` changes. */
export type Bump = { letter: string; n: number };

/** What the board shows now. */
export type Look<State> = {
  state: State;
  /** The moves up to here, and the state before the last of them. */
  moves: string;
  before: State | null;
  bump: Bump | null;
};

type Props<State> = {
  play: ViewProps;
  /** Hand in the same one while the level stays the same. */
  game: RoomGame<State>;
  w: number;
  h: number;
  /** The highest point ever drawn, in steps. */
  top: number;
  items: (look: Look<State>) => readonly IsoItem[];
  /** The item the walker stands on, or those of all walkers. */
  under: (state: State) => string | readonly string[];
  /** The cell of a tapped item, or -1. */
  cellOf: (state: State, id: string) => number;
  /** The board's label for screen readers, and what the last move did. */
  name: string;
  say: (look: Look<State>) => string;
  /** What the live region says of a refused move, when the type tells why. */
  refused?: (letter: string) => string | undefined;
  /** Why a move is refused, for everyone to read, where the board can't show it. */
  why?: (letter: string, state: State) => string | undefined;
  /**
   * The move of a tap, before the one to a neighbor cell; null: no move. What
   * moves when tapped must leave a way to step onto it with the mouse alone.
   * `last`: the last step in any direction, whatever was tapped since, or "".
   */
  letterOfTap?: (
    state: State,
    id: string,
    last: string,
  ) => string | null | undefined;
  /** The move of any key but the arrows, W, A, S, D and Backspace. */
  letterOfKey?: (state: State, e: KeyboardEvent) => string | undefined;
  /** The move of a step key with Shift, by the way it points; else a step. */
  letterOfShift?: (dir: Dir) => string;
  /** Drawn in front of the boxes, at every angle of a turn. */
  over?: (view: View, look: Look<State>) => ComponentChildren;
  /** The same for the ways things would go, which the player can hide. */
  ways?: (view: View, look: Look<State>) => ComponentChildren;
  /** The items have air that blows, which the player can hide; with `ways` one
   * switch hides both. */
  hasAir?: boolean;
  /** For a mouse: a button for each step, see IsoBoard. */
  hasArrows?: boolean;
  /** Between the turn buttons; beside the board on a wide screen. */
  children?: ComponentChildren | ((look: Look<State>) => ComponentChildren);
};

/**
 * `at`: the walker's cell. With several walkers there is none, and
 * `letterOfTap` tells the move of every tap. `left`: the gems not taken yet;
 * the board then shows a place for each.
 */
type Walk =
  | { at: number; left?: readonly unknown[] }
  | {
      walkers: readonly unknown[];
      at?: undefined;
      left?: readonly unknown[];
    };

export function RoomBoard<State extends Walk>(props: Props<State>) {
  const { game, w, h } = props;
  const { mode, submission, revealed, onSubmit, onCanUndo } = props.play;
  const { resetKey, undoKey, hintKey } = props.play;
  const t = useT();
  const review = mode === "review";
  const [moves, setMoves] = useState(() =>
    review ? reviewMoves(game, submission) : "",
  );
  const now = useRef(moves);
  const [shake, setShake] = useState(false);
  const [isWon, setIsWon] = useState(false); // in this play, not one before
  const { hideWays } = usePrefs();
  const [bump, setBump] = useState<Bump | null>(null);
  // The play after which nothing wins; every longer one is lost too.
  const [lostFrom, setLostFrom] = useState<string | null>(null);
  // `left`: how many of the last moves the picture still holds back.
  const [left, play] = useReplay(
    revealed ? SOLUTION_MS : HINT_MS,
    revealed ? moves.length : 0,
  );

  const show = (next: string) => {
    now.current = next;
    setMoves(next);
    setBump(null);
  };
  const stateNow = () => stateOf(game, now.current);
  const solved = () => game.isWon(stateNow());

  const go = (letter: string, isRepeat = false) => {
    if (review || solved()) return;
    play(0);
    if (moveOf(game, stateNow(), letter) && now.current.length < MAX_MOVES) {
      show(now.current + letter);
    } else if (!isRepeat) {
      // A held arrow is refused once, not at every repeat.
      setBump((b) => ({ letter, n: (b?.n ?? 0) + 1 }));
      const why = props.why?.(letter, stateNow());
      if (why) toast(why);
    }
  };

  const undo = () => {
    if (review || now.current === "" || solved()) return;
    play(0);
    show(now.current.slice(0, -1));
  };

  // Won: submitted at once, while the picture may still walk there.
  useEffect(() => {
    if (review || !solved()) return;
    if (onSubmit({ moves }).ok) setIsWon(true);
    else setShake(true);
  }, [moves]); // eslint-disable-line

  // Review shows the end; admin's solution plays from the start, over and over.
  useEffect(() => {
    if (!review) return;
    const past = reviewMoves(game, submission);
    show(past);
    if (revealed) play(past.length);
  }, [review, game, submission, revealed]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    show("");
    play(0);
    setShake(false);
    setIsWon(false);
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  // The solution is found once, soon after the board shows, never in a click.
  const hints = useMemo(() => createHints(game), [game]);
  useEffect(() => {
    const timer = setTimeout(hints.prepare, 300);
    return () => clearTimeout(timer);
  }, [hints]);

  // Each Hint press goes on to the next use of the force, or to the end.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved()) return;
    const from = now.current.length;
    const hint = hints.next(now.current);
    show(hint.moves);
    play(Math.max(0, hint.moves.length - from));
    if (hint.kind === "back") toast(t("room.back"));
  }, [hintKey]); // eslint-disable-line

  const shown = moves.slice(0, Math.max(0, moves.length - left));
  const past = useMemo(() => {
    const { states } = replayRoom(game, shown);
    return {
      state: states[states.length - 1] as State,
      before: states[states.length - 2] ?? null,
    };
  }, [game, shown]);
  const look: Look<State> = { ...past, moves: shown, bump };

  const total = game.start.left?.length ?? 0;
  const taken = total - (look.state.left?.length ?? 0);

  /** The letter of a tap; one on the walker means what it stands on. */
  const letterAt = (state: State, id: string) => {
    const last = now.current.replace(/[^UDLR]/g, "").slice(-1);
    if (id !== "walker") return props.letterOfTap?.(state, id, last);
    const under = props.under(state);
    return typeof under === "string"
      ? props.letterOfTap?.(state, under, last)
      : undefined;
  };
  // Only then is the walker in the way of a tap on what is behind it.
  const isTapped = Boolean(letterAt(look.state, "walker"));
  const items = props
    .items(look)
    .map((item) =>
      isTapped && item.id === "walker" ? { ...item, ghost: false } : item,
    );

  /** How long the last move flies: all of it, and the slowest walker. */
  const flight = moveMs(items);
  const walkers = items.filter(({ id }) => id.split(" ")[0] === "walker");
  const landing = Math.max(0, ...walkers.map((item) => moveMs([item])));
  // A step without a flight takes a moment as well.
  const cheer = useCheer(isWon && left === 0, Math.max(DEAD_MS, flight));

  // Looked for once the player rests, never in a press.
  const dead = !review && lostFrom !== null && moves.startsWith(lostFrom);
  useEffect(() => {
    if (review || dead || moves === "" || solved()) return;
    const wait = Math.max(DEAD_MS, flight);
    const timer = setTimeout(() => setLostFrom(hints.lostFrom(moves)), wait);
    return () => clearTimeout(timer);
  }, [review, dead, moves, hints]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && moves.length > 0);
  }, [moves, review, onCanUndo]);

  return (
    <div
      class={shake ? "room anim-shake" : "room"}
      data-lost={dead ? "" : undefined}
      data-cheer={cheer}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <IsoBoard
        w={w}
        h={h}
        top={props.top}
        items={items}
        name={props.name}
        resetKey={resetKey}
        say={
          (bump && props.refused?.(bump.letter)) ??
          (shown === "" ? "" : props.say(look))
        }
        review={review}
        mark={props.under(look.state)}
        corner={
          total > 0 && (
            <GemPlaces
              taken={taken}
              total={total}
              wait={landing}
              label={t("room.gems", { n: String(taken), all: String(total) })}
            />
          )
        }
        over={(view) => (
          <>
            {props.over?.(view, look)}
            {!hideWays && props.ways?.(view, look)}
          </>
        )}
        hides={
          props.ways && props.hasAir
            ? "both"
            : props.ways
              ? "ways"
              : props.hasAir
                ? "air"
                : undefined
        }
        isCheering={cheer === "now"}
        onStep={(dir, isRepeat, isShift) => {
          if (!isShift || !props.letterOfShift) go(dir, isRepeat);
          else if (!isRepeat) go(props.letterOfShift(dir));
        }}
        hasArrows={props.hasArrows}
        onTap={(id) => {
          const state = stateNow();
          let letter = letterAt(state, id);
          if (letter === undefined) {
            // -1 is also the "cell" of a step off the board: not to be asked.
            const cell = props.cellOf(state, id);
            const { at } = state;
            letter =
              cell < 0 || at === undefined ? null : adjacentDir(w, h, at, cell);
          }
          if (letter) go(letter);
        }}
        onKey={(e) => {
          const letter =
            e.key === "Backspace" ? null : props.letterOfKey?.(stateNow(), e);
          if (letter === undefined) return;
          e.preventDefault();
          if (letter === null) undo();
          // Held down it is still one press: a second could take it back.
          else if (!e.repeat) go(letter);
        }}
      >
        {typeof props.children === "function"
          ? props.children(look)
          : props.children}
      </IsoBoard>
      <DeadLine text={dead ? t("room.dead") : null} />
    </div>
  );
}
